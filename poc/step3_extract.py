"""Step 3 - AI extraction.

Fills passport fields from the documents. Every value carries its source (file, page,
quoted passage), a confidence score and a review status. Two extractors share the same
output format:

* "rules" (default, runs offline): label patterns per field. Deterministic, transparent,
  good for well-structured datasheets; it is the baseline the LLM must beat.
* "llm" (--llm): Claude reads each document and returns fields as structured JSON. A value
  is only accepted if its quoted passage really occurs on the cited page (no quote, no value).

After extraction: unit normalisation, conflict detection across document versions,
plausibility checks, and accuracy against the hand-made reference passport.
"""
import json
import re

from .common import DATA, load, save

# ---------------------------------------------------------------------------
# Field specifications: attribute id (Longlist v3.0) -> how to find it
#   kind: num | text | range | bool | prose | docref | composition
# ---------------------------------------------------------------------------
UNIT_FACTORS = {  # source unit -> (target unit, factor)
    "kw": ("W", 1000.0), "w": ("W", 1.0), "mohm": ("Ohm", 0.001), "ohm": ("Ohm", 1.0),
    "kg": ("kg", 1.0), "g": ("kg", 0.001), "ah": ("Ah", 1.0), "mah": ("Ah", 0.001),
    "v": ("V", 1.0), "kwh": ("kWh", 1.0), "%": ("%", 1.0), "c": ("1/h", 1.0),
    "years": ("years", 1.0), "cycles": ("cycles", 1.0),
    # spellings seen in real documents (Greek ohm sign, other languages)
    "mω": ("Ohm", 0.001), "ω": ("Ohm", 1.0), "year": ("years", 1.0), "år": ("years", 1.0), "jahre": ("years", 1.0),
}
NUM = r"(-?[\d.,]+)\s*(kW|W|mOhm|Ohm|kg|g|Ah|mAh|V|kWh|%|C|years|cycles)(?!\w)"
FIELDS = {
    6: ("text", r"serial number:\s*(\S+)"),
    10: ("text", r"^Model\s+(\S+)"),
    12: ("prose", r"Manufacturer:\s*(.+?)\.\s*Contact"),
    13: ("text", r"^Manufacturing place\s+(.+)$"),
    14: ("text", r"Manufacturing date:\s*(\d{4}-\d{2})"),
    15: ("num", r"^Commercial warranty\s+" + NUM),
    16: ("text", r"^Battery category\s+(.+)$"),
    17: ("num", r"^Battery mass\s+" + NUM),
    19: ("bool", r"Separate collection symbol:\s*present"),
    20: ("prose", r"(no chemical symbols for Pb or Cd are required)"),
    22: ("prose", r"Extinguishing agent:\s*(.+?\.)(?:\s|$)"),
    23: ("prose", r"Meaning of labels and symbols:\s*(.+?)(?=\s*Separate collection symbol:)"),
    24: ("docref", "declaration_of_conformity"),
    25: ("docref", "test_report"),
    35: ("text", r"^Battery chemistry\s+(.+)$"),
    37: ("composition", None),
    38: ("prose", r"Hazardous substances:\s*(.+?\.)\s*In case"),
    39: ("docref", "dismantling_manual"),
    40: ("prose", r"Spare parts:\s*(.+?\.)(?:\s|$)"),
    41: ("prose", r"Waste battery safety:\s*(.+?\.)(?:\s*$)"),
    42: ("prose", r"Safety measures:\s*(.+?\.)(?:\s|$)"),
    48: ("prose", r"Role of end-users in waste prevention:\s*(.+?\.)(?=\s*Role of)"),
    49: ("prose", r"Role of end-users in separate collection:\s*(.+?\.)(?=\s*Collection,)"),
    50: ("prose", r"Collection, second life and treatment:\s*(.+?\.)(?=\s*Waste battery)"),
    51: ("num", r"^Rated capacity\s+" + NUM),
    54: ("num", r"^Certified usable energy\s+" + NUM),
    58: ("num", r"^Minimum voltage\s+" + NUM),
    59: ("num", r"^Maximum voltage\s+" + NUM),
    60: ("num", r"^Nominal voltage\s+" + NUM),
    61: ("num", r"^Original power capability[^\n]*?\)\s+" + NUM),
    64: ("num", r"power limit\)\s+" + NUM),
    65: ("num", r"^Initial round trip energy efficiency\s+" + NUM),
    66: ("num", r"^Round trip energy efficiency at 50 % of cycle life\s+" + NUM),
    70: ("num", r"^Initial internal resistance, pack\s+" + NUM),
    71: ("num", r"^Initial internal resistance, pack\s+" + NUM),
    74: ("num", r"^Expected lifetime\s+" + NUM),
    75: ("num", r"^Expected lifetime, cycles\s+" + NUM),
    77: ("text", r"^Cycle-life reference test\s+(.+)$"),
    78: ("num", r"^C-rate of cycle-life test\s+" + NUM),
    79: ("num", r"^Capacity threshold for exhaustion\s+" + NUM),
    81: ("range", r"^Temperature range, idle state\s+(-?[\d.]+)\s*to\s*(-?[\d.]+)\s*°C"),
}
REVIEW_KINDS = {"prose", "docref", "composition", "bool"}  # drafted by AI, an expert signs off


def to_number(text):
    """'1,234.5' -> 1234.5, '409,6' -> 409.6 (decimal comma), '≥ 95' -> 95.0."""
    m = re.search(r"-?\d[\d.,\s]*", str(text).replace("\u2212", "-"))
    if not m:
        raise ValueError(f"no number in {text!r}")
    s = re.sub(r"\s", "", m.group(0)).rstrip(".,")
    if "," in s and "." in s:                      # the later separator is the decimal one
        s = s.replace(",", "") if s.rfind(".") > s.rfind(",") else s.replace(".", "").replace(",", ".")
    elif "," in s:
        head, _, tail = s.rpartition(",")
        s = s.replace(",", "") if len(tail) == 3 and s.count(",") >= 1 and len(head.replace(",", "")) <= 3 * s.count(",") else s.replace(",", ".")
    return float(s)


def normalise(value, unit, attr_id):
    target, factor = UNIT_FACTORS.get(unit.lower(), (unit, 1.0))
    v = round(value * factor, 6)
    if attr_id == 15 and target == "years":          # warranty is stored in months
        return v * 12, "months"
    return v, target


def _line_find(page, pattern):
    for line in page.splitlines():
        m = re.search(pattern, line.strip(), re.I)
        if m:
            return m, line.strip()
    return None, None


def rules_extract(docs):
    """Return {attr_id: [candidate, ...]} from all documents."""
    found = {}

    def add(attr_id, value, unit, doc, page_no, quote, conf, kind):
        found.setdefault(attr_id, []).append({
            "value": value, "unit": unit, "source": {"file": doc["file"], "page": page_no,
            "doc_version": doc["version"], "doc_date": doc["date"], "quote": quote[:300]},
            "confidence": conf, "kind": kind, "method": "rules"})

    for doc in docs:
        for page_no, page in enumerate(doc["pages"], start=1):
            joined = " ".join(page.split())
            for attr_id, (kind, pattern) in FIELDS.items():
                if kind in ("num", "text", "range"):
                    m, line = _line_find(page, pattern)
                    if not m:
                        continue
                    if kind == "num":
                        v, u = normalise(to_number(m.group(1)), m.group(2), attr_id)
                        add(attr_id, v, u, doc, page_no, line, 0.95, kind)
                    elif kind == "range":
                        add(attr_id, {"min": float(m.group(1)), "max": float(m.group(2))}, "°C",
                            doc, page_no, line, 0.95, kind)
                    else:
                        add(attr_id, m.group(1).strip(), "", doc, page_no, line, 0.9, kind)
                elif kind in ("prose", "bool"):
                    m = re.search(pattern, joined, re.I)
                    if m:
                        value = True if kind == "bool" else m.group(1).strip()
                        add(attr_id, value, "", doc, page_no, m.group(0), 0.85, kind)
            if doc["type"] == "safety_data_sheet":
                rows = re.findall(r"^(.+?)\s*\(CAS ([\d-]+)\)\s+([\d.]+)\s*%", page, re.M)
                if rows:
                    comp = [{"substance": n.strip(), "cas": c, "share_of_cell_mass_percent": float(s)}
                            for n, c, s in rows]
                    add(37, comp, "", doc, page_no, f"{len(comp)} ingredients in section 3", 0.9, "composition")
        for attr_id, (kind, doc_type) in FIELDS.items():
            if kind == "docref" and doc["type"] == doc_type:
                add(attr_id, {"document": doc["file"], "version": doc["version"], "date": doc["date"]},
                    "", doc, 1, doc["pages"][0].splitlines()[0], 0.9, kind)
    return found


def resolve(found):
    """Pick one value per field; flag conflicts between documents."""
    fields = {}
    for attr_id, cands in found.items():
        cands.sort(key=lambda c: (c["source"]["doc_date"] or "", c["source"]["doc_version"] or ""), reverse=True)
        best = dict(cands[0])
        distinct = {json.dumps(c["value"], sort_keys=True) for c in cands}
        best["alternatives"] = [{"value": c["value"], "source": c["source"]} for c in cands[1:]
                                if json.dumps(c["value"], sort_keys=True) != json.dumps(best["value"], sort_keys=True)]
        if len(distinct) > 1:
            best["status"] = "needs_review"
            best["review_reason"] = "documents disagree; newest version chosen"
            best["confidence"] = round(best["confidence"] * 0.8, 2)
        elif best["kind"] in REVIEW_KINDS:
            best["status"] = "needs_review"
            best["review_reason"] = "drafted text or document reference; expert sign-off needed"
        else:
            best["status"] = "extracted"
        fields[attr_id] = best
    return fields


def plausibility(fields):
    v = lambda i: fields.get(i, {}).get("value")
    checks = []

    def check(name, ok, detail):
        if ok is not None:
            checks.append({"check": name, "passed": bool(ok), "detail": detail})

    if all(isinstance(v(i), (int, float)) for i in (58, 60, 59)):
        check("minimum < nominal < maximum voltage", v(58) < v(60) < v(59), f"{v(58)} < {v(60)} < {v(59)} V")
    if all(isinstance(v(i), (int, float)) for i in (51, 60, 54)):
        e = v(51) * v(60) / 1000
        check("rated capacity x nominal voltage ~ usable energy (within 5 %)", abs(e - v(54)) / v(54) < 0.05,
              f"{v(51)} Ah x {v(60)} V = {e:.1f} kWh vs {v(54)} kWh")
    if all(isinstance(v(i), (int, float)) for i in (65, 66)):
        check("efficiency at 50 % cycle life <= initial efficiency", v(66) <= v(65), f"{v(66)} % <= {v(65)} %")
    if isinstance(v(81), dict):
        check("idle temperature range min < max", v(81)["min"] < v(81)["max"], f"{v(81)['min']} to {v(81)['max']} °C")
    if isinstance(v(17), (int, float)) and isinstance(v(54), (int, float)):
        wh_per_kg = v(54) * 1000 / v(17)
        check("pack energy density plausible (100-300 Wh/kg)", 100 <= wh_per_kg <= 300, f"{wh_per_kg:.0f} Wh/kg")
    return checks


def accuracy(fields):
    ref = json.loads((DATA / "reference_passport.json").read_text())["fields"]
    rows = []
    for key, expected in ref.items():
        got = fields.get(int(key), {}).get("value")
        if isinstance(expected, (int, float)) and isinstance(got, (int, float)):
            ok = abs(got - expected) <= abs(expected) * 0.01
        elif isinstance(expected, str) and isinstance(got, str):
            ok = expected.lower() in got.lower()
        else:
            ok = got == expected
        rows.append({"id": int(key), "expected": expected, "extracted": got, "correct": ok})
    correct = sum(r["correct"] for r in rows)
    return {"fields_in_reference": len(rows), "correct": correct,
            "accuracy_percent": round(100 * correct / len(rows), 1), "details": rows}


def run(use_llm=False):
    docs = load("inventory.json")
    if use_llm:
        from .step3_llm import llm_extract
        found = llm_extract(docs, load("rules.json"))
    else:
        found = rules_extract(docs)
    fields = resolve(found)
    checks = plausibility(fields)
    acc = accuracy(fields)
    save("extraction.json", {"method": "llm" if use_llm else "rules",
                             "fields": {str(k): v for k, v in sorted(fields.items())},
                             "plausibility": checks, "accuracy": acc})
    review = sum(f["status"] == "needs_review" for f in fields.values())
    print(f"[3] {len(fields)} fields found ({review} need review); "
          f"accuracy vs reference {acc['correct']}/{acc['fields_in_reference']} = {acc['accuracy_percent']} %; "
          f"plausibility {sum(c['passed'] for c in checks)}/{len(checks)} passed")
    for f_id, f in sorted(fields.items()):
        if f.get("alternatives"):
            alt = f["alternatives"][0]
            print(f"    conflict in field {f_id}: chose {f['value']} from {f['source']['file']}, "
                  f"older {alt['source']['file']} says {alt['value']}")
    return fields
