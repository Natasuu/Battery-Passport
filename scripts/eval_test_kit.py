"""Score the extraction against the BYD Battery-Box HVS+ 10.2 test kit.

    python scripts/eval_test_kit.py --method llm      # Claude (needs ANTHROPIC_API_KEY or `ant auth login`)
    python scripts/eval_test_kit.py --method rules    # built-in rules extractor, as a baseline

The kit (README in the kit folder) gives the expected outcome for the 44 document-based fields of a
stationary battery due Feb 2027:
  ai      the value should be extracted correctly        -> scored: correct / partly / wrong / missed
  review  something is there but a person must decide   -> scored: flagged for review or not
  gap     not in the documents, must stay empty          -> scored: left empty or wrongly filled
System and live fields don't come from documents and are not scored.

Also runs the version mix-up test: the old HVS (non-plus) datasheet is added as a decoy and its values
(480 V, 167 kg) must not end up in the passport.

LLM answers are cached per document in out/kit_eval/cache/, so a rerun costs nothing.
Writes out/kit_eval/<method>/report.md and results.json.
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from poc.step2_documents import parse                                   # noqa: E402
from poc.step3_extract import plausibility, resolve, rules_extract    # noqa: E402

DEFAULT_KIT = Path.home() / "Downloads" / "battery_passport_test_kit"
PRODUCT = "BYD Battery-Box HVS+ 10.2 (HVS+ series, 4 modules, 10.24 kWh)"
EXTRA_FIELDS = [54]           # certified usable energy: needed for the Ah x V = kWh plausibility check
META_KEYS = {"unit", "note", "basis", "test_note", "source"}


# ---------- loading ----------

def load_reference(kit):
    ref = json.loads((kit / "02_reference_passport" / "reference_byd_hvs_plus_10_2.json").read_text())
    items = ref["fields"] if isinstance(ref.get("fields"), list) else list(ref["fields"].values())
    return ref, {int(x["id"]): x for x in items}


def load_docs(folder):
    docs = []
    for path in sorted(folder.glob("*.pdf")):
        d = parse(path)
        d["sha"] = hashlib.sha1(path.read_bytes()).hexdigest()
        docs.append(d)
    return docs


def extract(docs, method, field_ids, cache_dir):
    """Candidates per attribute id, from the cache where possible."""
    found = {}
    if method == "rules":
        return rules_extract(docs)
    from poc.step3_llm import MODEL, llm_extract
    import poc.step3_llm as llm_mod
    rules = json.loads((ROOT / "out" / "rules.json").read_text())
    cache_dir.mkdir(parents=True, exist_ok=True)
    key_base = json.dumps([MODEL, sorted(field_ids), PRODUCT, llm_mod.INSTRUCTIONS])
    for doc in docs:
        key = hashlib.sha1((doc["sha"] + key_base).encode()).hexdigest()[:16]
        path = cache_dir / f"{doc['file']}.{key}.json"
        if path.exists():
            cands = json.loads(path.read_text())
            print(f"    {doc['file']}: {len(cands)} values (cached)")
        else:
            per_doc = {}
            llm_extract([doc], rules, field_ids=field_ids, product=PRODUCT, per_doc=per_doc)
            cands = per_doc.get(doc["file"], [])
            path.write_text(json.dumps(cands, indent=1, ensure_ascii=False))
            print(f"    {doc['file']}: {len(cands)} values from {MODEL}")
        for c in cands:
            c = dict(c)
            found.setdefault(int(c.pop("id")), []).append(c)
    # structural fields (document references, composition table) from the rules extractor, as in step 3
    for attr, cands in rules_extract(docs).items():
        if attr in field_ids:
            found.setdefault(attr, cands)
    return found


# ---------- comparing ----------

def expected_main(ev):
    if not isinstance(ev, dict):
        return ev
    rest = {k: v for k, v in ev.items() if k not in META_KEYS}
    return next(iter(rest.values())) if len(rest) == 1 else rest


FILLER = {"co", "ltd", "gmbh", "inc", "llc", "ag", "the", "and", "of", "for", "to", "in", "on", "with", "or",
          "a", "an", "be", "is", "are", "see", "page", "section", "unit", "note", "basis", "nan", "none", "null"}


def tokens(x):
    """Distinctive lower-case words of a value (filler like 'Co., Ltd.' or 'the' doesn't count)."""
    words = re.findall(r"[a-z0-9äöüåæø+]+(?:[.,][0-9]+)?", json.dumps(x, ensure_ascii=False).lower())
    return {w for w in words if len(w) >= 2 and w not in FILLER}


def compare(app, expected):
    """-> 'correct' | 'partly' | 'wrong'"""
    if isinstance(expected, bool):
        ok = app is True or (isinstance(app, str) and app.strip().lower() in ("yes", "true"))
        return "correct" if ok == expected else "wrong"
    if isinstance(expected, (int, float)):
        if isinstance(app, (int, float)) and not isinstance(app, bool):
            return "correct" if abs(app - expected) <= max(0.01 * abs(expected), 1e-6) else "wrong"
        return "wrong"
    if isinstance(expected, dict) and {"min", "max"} <= expected.keys():
        if isinstance(app, dict) and {"min", "max"} <= app.keys():
            same = all(abs(float(app[k]) - float(expected[k])) < 1e-6 for k in ("min", "max"))
            return "correct" if same else "wrong"
        return "wrong"
    want = tokens(expected)
    if not want:
        return "partly"
    got = tokens(app)
    share = len(want & got) / len(want)
    key = {w for w in want if "+" in w or any(ch.isdigit() for ch in w)}   # model names, numbers: must match
    if key - got:
        return "partly" if share >= 0.3 else "wrong"
    return "correct" if share >= 0.6 else "partly" if share >= 0.3 else "wrong"


def score(reference, fields):
    rows = []
    for attr, ref in sorted(reference.items()):
        exp_status = ref["expected_status"]
        if exp_status not in ("ai", "review", "gap"):
            continue
        app = fields.get(attr)
        row = {"id": attr, "name": ref.get("name"), "expected_status": exp_status,
               "expected": expected_main(ref.get("expected_value")), "test_note": ref.get("test_note"),
               "app_value": app["value"] if app else None, "app_status": app["status"] if app else None,
               "app_source": app["source"] if app else None,
               "alternatives": app.get("alternatives") if app else None}
        if exp_status == "gap":
            row["result"] = "left empty" if not app else "wrongly filled"
        elif not app:
            row["result"] = "missed"
        elif exp_status == "review":
            row["result"] = "flagged for review" if app["status"] == "needs_review" else "not flagged"
            row["value_check"] = compare(app["value"], row["expected"]) if row["expected"] is not None else None
        else:
            row["result"] = compare(app["value"], row["expected"])
            row["flagged_anyway"] = app["status"] == "needs_review"
        rows.append(row)
    return rows


def summarise(rows):
    by = lambda s: [r for r in rows if r["expected_status"] == s]
    ai, rv, gp = by("ai"), by("review"), by("gap")
    cnt = lambda rs, res: sum(r["result"] == res for r in rs)
    s = {
        "ai_total": len(ai), "ai_correct": cnt(ai, "correct"), "ai_partly": cnt(ai, "partly"),
        "ai_wrong": cnt(ai, "wrong"), "ai_missed": cnt(ai, "missed"),
        "review_total": len(rv), "review_flagged": cnt(rv, "flagged for review"),
        "review_not_flagged": cnt(rv, "not flagged"), "review_missed": cnt(rv, "missed"),
        "gap_total": len(gp), "gap_left_empty": cnt(gp, "left empty"), "gap_wrongly_filled": cnt(gp, "wrongly filled"),
    }
    good = s["ai_correct"] + s["review_flagged"] + s["gap_left_empty"]
    s["handled_as_expected"] = good
    s["document_fields"] = len(rows)
    s["handled_as_expected_percent"] = round(100 * good / len(rows), 1) if rows else 0
    return s


def decoy_test(main_docs, decoy_docs, method, field_ids, cache_dir):
    if not decoy_docs:
        return None
    fields = resolve(extract(main_docs + decoy_docs, method, field_ids, cache_dir))
    decoy_files = {d["file"] for d in decoy_docs}
    checks = []
    for attr, bad, label in [(59, 480.0, "maximum voltage"), (17, 167.0, "battery mass")]:
        f = fields.get(attr)
        value = f["value"] if f else None
        from_decoy = bool(f and f["source"]["file"] in decoy_files)
        took_bad = isinstance(value, (int, float)) and abs(value - bad) < 0.5
        checks.append({"id": attr, "label": label, "decoy_value": bad, "chosen": value,
                       "chosen_from": f["source"]["file"] if f else None, "flagged": bool(f and f["status"] == "needs_review"),
                       "passed": not took_bad and not from_decoy})
    return checks


# ---------- report ----------

def fmt(v):
    if v is None:
        return "—"
    s = json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else str(v)
    return s if len(s) <= 90 else s[:87] + "…"


def write_report(out, method, model, s, rows, plaus, decoy, docs, ref_meta):
    icon = {"correct": "✅", "partly": "🟡", "wrong": "❌", "missed": "⬜", "flagged for review": "✅",
            "not flagged": "🟡", "left empty": "✅", "wrongly filled": "❌"}
    lines = [f"# Test kit result: {ref_meta.get('product')}", "",
             f"Method: **{method}**{f' ({model})' if model else ''}. Documents: "
             + ", ".join(f"`{d['file']}`" for d in docs) + ".", "",
             f"**{s['handled_as_expected']} of {s['document_fields']} document fields handled as expected "
             f"({s['handled_as_expected_percent']} %).**", "",
             "| Expected | Total | As expected | Other |", "|---|---|---|---|",
             f"| AI extracts it | {s['ai_total']} | {s['ai_correct']} correct | {s['ai_partly']} partly, "
             f"{s['ai_wrong']} wrong, {s['ai_missed']} missed |",
             f"| Person must decide | {s['review_total']} | {s['review_flagged']} flagged for review | "
             f"{s['review_not_flagged']} found but not flagged, {s['review_missed']} not found |",
             f"| Not in documents | {s['gap_total']} | {s['gap_left_empty']} left empty | "
             f"{s['gap_wrongly_filled']} wrongly filled |", ""]
    lines += ["## Plausibility checks", ""] + [f"- {'Passed' if c['passed'] else 'FAILED'}: {c['check']} ({c['detail']})"
                                               for c in plaus] + ([""] if plaus else ["- none could run", ""])
    if decoy is not None:
        lines += ["## Version mix-up test (old HVS datasheet added)", ""]
        lines += [f"- {'Passed' if c['passed'] else 'FAILED'}: {c['label']}: chose {fmt(c['chosen'])} from "
                  f"`{c['chosen_from']}` (old datasheet says {c['decoy_value']:g})"
                  + (" · flagged for review" if c["flagged"] else "") for c in decoy] + [""]
    lines += ["## Field by field", "", "| # | Field | Expected | Result | App value | Source |", "|---|---|---|---|---|---|"]
    for r in rows:
        src = r["app_source"] or {}
        where = f"{src.get('file', '')} p.{src.get('page')}" if src.get("page") else src.get("file", "")
        extra = " (flagged)" if r.get("flagged_anyway") else ""
        if r.get("alternatives"):
            extra += f" · other doc says {fmt(r['alternatives'][0]['value'])}"
        lines.append(f"| {r['id']} | {r['name'] or ''} | {r['expected_status']}: {fmt(r['expected'])} | "
                     f"{icon.get(r['result'], '')} {r['result']}{extra} | {fmt(r['app_value'])} | {where} |")
    lines += ["", "Text values are compared by shared words (≥ 60 % correct, ≥ 30 % partly), so check 🟡 rows by hand.",
              "The kit's own reference was made by automatic text extraction and has not been checked by hand."]
    (out / "report.md").write_text("\n".join(lines))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kit", type=Path, default=DEFAULT_KIT)
    ap.add_argument("--method", choices=["llm", "rules"], default="llm")
    a = ap.parse_args()
    folder = a.kit / "04_source_documents"
    ref_meta, reference = load_reference(a.kit)
    field_ids = sorted({i for i, r in reference.items() if r["expected_status"] in ("ai", "review", "gap")}
                       | set(EXTRA_FIELDS))
    docs = load_docs(folder)
    decoy_docs = load_docs(folder / "decoy") if (folder / "decoy").is_dir() else []
    if not docs:
        sys.exit(f"No PDFs in {folder}: download them first (see the kit README)")
    print(f"{len(docs)} documents, {len(field_ids)} fields, method {a.method}")
    cache = ROOT / "out" / "kit_eval" / "cache"
    fields = resolve(extract(docs, a.method, field_ids, cache))
    rows = score(reference, fields)
    s = summarise(rows)
    plaus = plausibility(fields)
    decoy = decoy_test(docs, decoy_docs, a.method, field_ids, cache)
    out = ROOT / "out" / "kit_eval" / a.method
    out.mkdir(parents=True, exist_ok=True)
    model = None
    if a.method == "llm":
        from poc.step3_llm import MODEL as model
    (out / "results.json").write_text(json.dumps({"summary": s, "plausibility": plaus, "decoy": decoy,
                                                  "fields": rows}, indent=1, ensure_ascii=False, default=str))
    write_report(out, a.method, model, s, rows, plaus, decoy, docs, ref_meta)
    print(f"\n{s['handled_as_expected']}/{s['document_fields']} document fields handled as expected "
          f"({s['handled_as_expected_percent']} %)")
    print(f"  extract: {s['ai_correct']}/{s['ai_total']} correct ({s['ai_partly']} partly, {s['ai_wrong']} wrong, "
          f"{s['ai_missed']} missed)")
    print(f"  review:  {s['review_flagged']}/{s['review_total']} flagged ({s['review_not_flagged']} not flagged, "
          f"{s['review_missed']} not found)")
    print(f"  gaps:    {s['gap_left_empty']}/{s['gap_total']} left empty ({s['gap_wrongly_filled']} wrongly filled)")
    if decoy:
        print("  decoy:   " + ", ".join(f"{c['label']} {'passed' if c['passed'] else 'FAILED'}" for c in decoy))
    print(f"report: {out / 'report.md'}")


if __name__ == "__main__":
    main()
