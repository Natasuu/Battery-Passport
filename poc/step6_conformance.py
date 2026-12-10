"""Step 6 - Conformance check.

Checks the draft passport against the Longlist v3.0 rules for one battery category and
scope: which fields are required (incl. evaluated conditions), whether each is filled,
needs review, comes from live BMS data, or is missing - and who should supply what is
missing. This is a pre-check before the official BatteryPass-Ready test environment,
which remains the reference (and is itself not a certification).
"""
from .common import REQUIRED_LEVELS, load, save

SYSTEM_FIELDS = {1, 2, 3, 4, 5, 9, 18}        # set by the passport software (step 7)
CARBON_FIELDS = {21, 26, 27, 28, 29, 30, 31, 32, 33}
OWNERS = {
    "test lab (type test report)": {25, 53, 63, 68, 72},
    "compliance (registry identifiers, economic operator)": {7, 8, 11},
    "suppliers (recycled / renewable content, due diligence)": {34, 43, 44, 45, 46, 47},
}


def owner_for(attr_id):
    return next((o for o, ids in OWNERS.items() if attr_id in ids), "product engineering")


def condition_applies(cond, ctx):
    c = cond.lower()
    if not c or c == "n.a.":
        return True
    if "bms" in c and "sbess" in c:
        return ctx["category"] == "SBESS"
    for element in ("nickel", "cobalt", "lithium", "lead"):
        if f"if {element} present" in c:
            return ctx["elements"].get(element, False)
    if "pb / cd" in c:
        return bool(ctx["pb_cd_symbols_needed"])
    if "warranty" in c:
        return ctx["has_warranty"]
    if "rechargeable" in c or "cycle application" in c:
        return True          # EV/industrial traction packs are rechargeable cycle applications
    return None              # unknown condition: flag for manual check


def run(category="EV", scope="feb2027"):
    rules = load("rules.json")
    fields = load("extraction.json")["fields"]
    subs = load("substances.json")
    try:
        carbon = load("carbon_estimate.json")
    except FileNotFoundError:
        carbon = None
    ctx = {"category": category, "elements": subs["element_flags"],
           "pb_cd_symbols_needed": subs["pb_cd_symbols_needed"], "has_warranty": "15" in fields}

    report = []
    for r in rules:
        level = r["requirement"][category]
        in_scope = scope == "all" or r["due_feb_2027"]
        applies = level in REQUIRED_LEVELS or (level == "C" and condition_applies(r["condition"], ctx))
        if level == "C" and condition_applies(r["condition"], ctx) is None:
            status = "check_condition"
        elif level in ("-", "") or (level == "C" and not applies):
            status = "not_applicable"
        elif str(r["id"]) in fields:
            status = fields[str(r["id"])]["status"]          # extracted | needs_review
        elif r["id"] == 36 and subs["critical_raw_materials"]:
            status = "needs_review"
        elif r["id"] in SYSTEM_FIELDS:
            status = "system"
        elif r["dynamic"]:
            status = "live_data"
        elif r["id"] in CARBON_FIELDS and carbon:
            status = "estimate_only"
        else:
            status = "missing"
        report.append({"id": r["id"], "attribute": r["attribute"], "level": level,
                       "required": applies and level != "V", "due_feb_2027": r["due_feb_2027"],
                       "in_scope": in_scope, "status": status,
                       "owner": owner_for(r["id"]) if status == "missing" else None})

    req = [x for x in report if x["required"] and x["in_scope"]]
    count = lambda s: sum(x["status"] == s for x in req)
    summary = {"category": category, "scope": scope, "required_fields": len(req),
               **{s: count(s) for s in ("extracted", "system", "needs_review", "live_data",
                                        "estimate_only", "missing", "check_condition")}}
    summary["filled_automatically_percent"] = round(100 * (summary["extracted"] + summary["system"]) / len(req), 1)
    summary["filled_incl_review_percent"] = round(
        100 * (summary["extracted"] + summary["system"] + summary["needs_review"]) / len(req), 1)
    gaps = [x for x in req if x["status"] == "missing"]
    save("readiness.json", {"summary": summary, "fields": report, "gaps": gaps})
    print(f"[6] {category}, {scope}: {len(req)} required fields - {summary['extracted']} extracted, "
          f"{summary['system']} set by system, {summary['needs_review']} need review, "
          f"{summary['live_data']} need live BMS data, {summary['missing']} missing")
    for g in gaps:
        print(f"    gap {g['id']:>2} {g['attribute'][:55]:<55} -> {g['owner']}")
    return summary
