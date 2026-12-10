"""Step 5 - Substance check.

Uses the composition extracted from the safety data sheet (field 37) to:
* list critical raw materials (field 36),
* set the element flags that decide conditional fields (recycled nickel, cobalt,
  lithium, lead content: fields 43-46),
* check CAS numbers against a candidate-list sample (substances of very high concern),
* decide whether the Pb/Cd chemical symbols (field 20) apply.
Demo lists live in data/substance_lists_demo.json; replace them with the official lists.
"""
import json
import re

from .common import DATA, load, save


def run():
    lists = json.loads((DATA / "substance_lists_demo.json").read_text())
    fields = load("extraction.json")["fields"]
    comp = fields.get("37", {}).get("value") or []
    names = " ".join(c["substance"].lower() for c in comp)
    has = lambda kws: any(re.search(rf"\b{re.escape(k)}\b", names) for k in kws)   # whole words only
    crm = sorted(m for m, kws in lists["critical_raw_materials_subset"].items() if has(kws))
    flags = {el: has(kws) for el, kws in lists["elements_for_conditions"].items()}
    svhc_cas = {s["cas"]: s["name"] for s in lists["candidate_list_sample"]}
    svhc_hits = [c for c in comp if c["cas"] in svhc_cas]
    pbcd_text = (fields.get("20", {}).get("value") or "").lower()
    pbcd_symbols_needed = None if not pbcd_text else "no chemical symbols" not in pbcd_text
    result = {
        "critical_raw_materials": crm,
        "critical_raw_materials_note": "graphite counts only if natural graphite - confirm with the supplier",
        "element_flags": flags,
        "candidate_list_hits": svhc_hits,
        "pb_cd_symbols_needed": pbcd_symbols_needed,
        "ingredients_checked": len(comp),
    }
    save("substances.json", result)
    print(f"[5] {len(comp)} ingredients checked: critical raw materials {', '.join(crm) or 'none'}; "
          f"present for recycled-content conditions: {', '.join(k for k, v in flags.items() if v) or 'none'}; "
          f"candidate-list hits: {len(svhc_hits)}")
    return result
