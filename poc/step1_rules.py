"""Step 1 - Target structure.

Reads the BatteryPass-Ready Data Attribute Longlist v3.0 (November 2026) and turns it
into a rules table: one entry per attribute with its requirement level per battery
category, condition, February-2027 scope, format, unit, access rights, static/dynamic
and the technical (JSON) name.
"""
import openpyxl

from .common import CATEGORIES, LONGLIST, clean, save


def build_rules():
    wb = openpyxl.load_workbook(LONGLIST, read_only=True)
    rows = list(wb["Data attribute longlist_v3.0"].iter_rows(values_only=True))
    header = [clean(h) for h in rows[6]]
    assert header[12] == "Attribute" and header[9].startswith("Mandatory from Feb"), "Unexpected longlist layout"

    # Technical names live on a separate sheet, keyed by attribute number.
    tech = {}
    for r in list(wb["Technical references"].iter_rows(values_only=True))[12:]:
        if r[0] is None or r[4] is None:
            continue
        names = [n.strip() for n in str(r[4]).replace("&", "\n").replace(";", "\n").split("\n") if n.strip()]
        tech.setdefault(int(r[0]), [])
        tech[int(r[0])] += [n for n in names if n not in tech[int(r[0])]]

    rules = []
    for r in rows[7:]:
        if r[1] in (None, ""):
            continue
        n = int(r[1])
        access = clean(r[26]).lower()
        rules.append({
            "id": n,
            "attribute": clean(r[12]),
            "definition": clean(r[20]),
            "category": clean(r[10]),
            "subcategory": clean(r[11]),
            "din_dke_spec_99100": clean(r[2]),
            "requirement": {cat: clean(r[col]) or "-" for cat, col in CATEGORIES.items()},
            "condition": clean(r[8]),
            "due_feb_2027": clean(r[9]).lower() == "yes",
            "unit": clean(r[24]),
            "format": clean(r[25]),
            "access": "public" if access.startswith("public")
                      else "legitimate_interest" if "legitimate" in access
                      else "authorities" if access else "unknown",
            "dynamic": clean(r[28]).lower().startswith("dyn"),
            "eu_registry_name": clean(r[18]),
            "technical_names": tech.get(n, []),
        })
    return rules


def run():
    rules = build_rules()
    path = save("rules.json", rules)
    due = sum(r["due_feb_2027"] for r in rules)
    print(f"[1] {len(rules)} attributes from Longlist v3.0 ({due} due 18 Feb 2027) -> {path.name}")
    return rules
