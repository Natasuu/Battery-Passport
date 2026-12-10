"""Longlist v3.0 rules for the API: field names, scope check and readiness.

Reuses the pipeline's rules (out/rules.json, step 1) and its conformance logic (step 6).
"""
import json
from functools import lru_cache
from pathlib import Path

from poc.common import REQUIRED_LEVELS
from poc.step6_conformance import SYSTEM_FIELDS, condition_applies, owner_for
from poc.step7_publish import tech_name

RULES_PATH = Path(__file__).resolve().parent.parent / "out" / "rules.json"

CATEGORY_LABELS = {
    "EV": "Electric vehicle (EV) battery",
    "LMT": "Light means of transport (LMT) battery",
    "OTHER_INDUSTRIAL": "Industrial battery > 2 kWh",
    "SBESS": "Stationary battery energy storage system > 2 kWh",
    "INDUSTRIAL_NO_BMS": "Industrial battery > 2 kWh without BMS",
}
# Elements a chemistry contains, for conditional fields such as recycled content
CHEMISTRY_ELEMENTS = {"nmc": {"nickel", "cobalt", "lithium"}, "nca": {"nickel", "cobalt", "lithium"},
                      "lco": {"cobalt", "lithium"}, "lfp": {"lithium"}, "lmo": {"lithium"},
                      "lithium": {"lithium"}, "lead": {"lead"}, "na-ion": set(), "sodium": set()}
FILLED = {"extracted", "approved", "system", "live"}


@lru_cache
def rules():
    if not RULES_PATH.exists():
        raise RuntimeError("out/rules.json is missing: run `python run.py` first")
    return json.loads(RULES_PATH.read_text())


@lru_cache
def by_id():
    return {r["id"]: r for r in rules()}


@lru_cache
def name_index():
    """Every technical name (and the canonical one used in passports) -> attribute id."""
    index = {}
    for r in rules():
        for n in r["technical_names"]:
            index.setdefault(n, r["id"])
        index[tech_name(r)] = r["id"]
    return index


def resolve_name(name_or_id):
    """'batteryWeight', '17' or 17 -> (17, 'batteryWeight'); unknown -> None."""
    key = str(name_or_id)
    attr = int(key) if key.isdigit() and int(key) in by_id() else name_index().get(key)
    return (attr, tech_name(by_id()[attr])) if attr else None


def elements_for(chemistry):
    chem = (chemistry or "").lower()
    return set().union(*(els for k, els in CHEMISTRY_ELEMENTS.items() if k in chem))


def required_fields(category, *, scope="feb2027", chemistry="", rechargeable=True, has_warranty=True):
    """Fields that apply to a battery of this category: mandatory ones plus conditional ones whose condition holds."""
    els = elements_for(chemistry)
    ctx = {"category": category, "elements": {e: e in els for e in ("nickel", "cobalt", "lithium", "lead")},
           "pb_cd_symbols_needed": "lead" in els, "has_warranty": has_warranty}
    out = []
    for r in rules():
        if scope == "feb2027" and not r["due_feb_2027"]:
            continue
        level = r["requirement"][category]
        if level in REQUIRED_LEVELS:
            applies = True
        elif level == "C":
            c = r["condition"].lower()
            applies = rechargeable if ("rechargeable" in c or "cycle" in c) else condition_applies(r["condition"], ctx)
        else:
            continue
        if applies is False:
            continue
        out.append({"id": r["id"], "name": tech_name(r), "attribute": r["attribute"], "level": level,
                    "access": r["access"], "dynamic": r["dynamic"], "conditional": level == "C",
                    "condition_unclear": applies is None})
    return out


def scope_check(battery_type, energy_kwh=None, mass_kg=None, sealed=None, has_bms=None, stationary=None,
                rechargeable=True, chemistry=""):
    """The board's four questions -> does it need a passport, which longlist category, which fields."""
    t = battery_type.lower()
    notes = []

    def no(reason):
        return {"passport_needed": False, "category": None, "reasons": notes + [reason], "required_fields": 0}

    if t in ("sli", "starter"):
        return no("Starter (SLI) batteries are outside the passport scope.")
    if t == "portable":
        return no("Portable batteries do not need a passport (labelling rules still apply).")
    if t == "lmt":
        if sealed is False or (mass_kg is not None and mass_kg > 25):
            notes.append("Not sealed or over 25 kg, so it counts as an industrial battery, not LMT.")
            t = "industrial"
        else:
            category = "LMT"
    if t == "ev":
        category = "EV"
    if t == "industrial":
        if energy_kwh is None:
            raise ValueError("energy_kwh is needed for industrial batteries")
        if energy_kwh <= 2:
            return no("Industrial batteries of 2 kWh or less do not need a passport.")
        category = ("SBESS" if stationary and has_bms else "OTHER_INDUSTRIAL" if has_bms else "INDUSTRIAL_NO_BMS")
    elif t not in ("ev", "lmt"):
        raise ValueError("battery_type must be one of EV, LMT, industrial, portable, SLI")

    fields = required_fields(category, chemistry=chemistry, rechargeable=rechargeable)
    return {
        "passport_needed": True, "category": category, "category_label": CATEGORY_LABELS[category],
        "reasons": notes + [f"{CATEGORY_LABELS[category]}: passport required from 18 Feb 2027 "
                            "(Regulation (EU) 2023/1542, Art. 77)."],
        "required_fields": len(fields),
        "breakdown": {"set_by_system": sum(f["id"] in SYSTEM_FIELDS for f in fields),
                      "from_bms": sum(f["dynamic"] and f["id"] not in SYSTEM_FIELDS for f in fields),
                      "from_documents": sum(not f["dynamic"] and f["id"] not in SYSTEM_FIELDS for f in fields)},
        "fields": fields,
    }


def readiness(category, stored, live_names=(), *, chemistry="", scope="feb2027"):
    """Status of every required field. stored: {name: status} of the passport's fields."""
    stored_ids = {}
    for name, status in stored.items():
        hit = resolve_name(name)
        if hit:
            stored_ids[hit[0]] = status
    live_ids = {resolve_name(n)[0] for n in live_names if resolve_name(n)}
    has_warranty = 15 in stored_ids
    rows = []
    for f in required_fields(category, scope=scope, chemistry=chemistry, has_warranty=has_warranty):
        if f["id"] in stored_ids and stored_ids[f["id"]] not in ("missing", "rejected"):
            status = stored_ids[f["id"]]
        elif f["id"] in SYSTEM_FIELDS:
            status = "system"
        elif f["dynamic"]:
            status = "live" if f["id"] in live_ids else "awaiting_bms_data"
        else:
            status = "missing"
        rows.append({**f, "status": status, "owner": owner_for(f["id"]) if status == "missing" else None})
    n = len(rows) or 1
    count = lambda pred: sum(1 for x in rows if pred(x["status"]))
    summary = {"category": category, "scope": scope, "required_fields": len(rows),
               "filled": count(lambda s: s in FILLED), "needs_review": count(lambda s: s == "needs_review"),
               "awaiting_bms_data": count(lambda s: s == "awaiting_bms_data"), "missing": count(lambda s: s == "missing")}
    summary["ready_percent"] = round(100 * summary["filled"] / n, 1)
    summary["ready_incl_review_percent"] = round(100 * (summary["filled"] + summary["needs_review"]) / n, 1)
    summary["complete"] = summary["filled"] == len(rows)
    return {"summary": summary, "fields": rows,
            "gaps": [x for x in rows if x["status"] in ("missing", "needs_review", "awaiting_bms_data")]}
