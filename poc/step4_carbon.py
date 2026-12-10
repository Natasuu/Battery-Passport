"""Step 4 - Carbon estimate (optional for Feb 2027: the carbon footprint fields are not due yet).

Bill of materials x emission factors -> first estimate per kWh, split into life-cycle
stages. The demo factors in data/emission_factors_demo.csv are PLACEHOLDERS, not real
data: replace them with ÖKOBAUDAT or EU Environmental Footprint datasets. Even then the
result is an estimate, not the declared carbon footprint under the Battery Regulation.
"""
import csv

from .common import DATA, load, save

PRODUCTION_KG_PER_KWH = 5.0   # placeholder: cell/pack assembly energy
DISTRIBUTION_SHARE = 0.01     # placeholder
END_OF_LIFE_SHARE = 0.02      # placeholder


def run():
    factors = {r["material"]: r for r in csv.DictReader(open(DATA / "emission_factors_demo.csv"))}
    bom = list(csv.DictReader(open(DATA / "bill_of_materials_demo.csv")))
    energy = load("extraction.json")["fields"].get("54", {}).get("value")
    if not energy:
        print("[4] skipped: certified usable energy (field 54) not found")
        return None
    lines, raw = [], 0.0
    for item in bom:
        f = factors[item["material"]]
        kg = float(item["mass_kg"]) * float(f["kg_co2e_per_kg"])
        raw += kg
        lines.append({**item, "kg_co2e": round(kg, 1), "factor_source": f["source"]})
    production = PRODUCTION_KG_PER_KWH * energy
    subtotal = raw + production
    distribution, eol = subtotal * DISTRIBUTION_SHARE, subtotal * END_OF_LIFE_SHARE
    total = subtotal + distribution + eol
    stages = {"raw_material_acquisition_and_pre_processing": raw, "main_product_production": production,
              "distribution": distribution, "end_of_life_and_recycling": eol}
    placeholder = any("PLACEHOLDER" in f["source"] for f in factors.values())
    result = {
        "status": "DEMO - placeholder factors, not a carbon footprint" if placeholder else "estimate",
        "total_kg_co2e": round(total), "kg_co2e_per_kwh": round(total / energy, 1),
        "stage_shares_percent": {k: round(100 * v / total, 1) for k, v in stages.items()},
        "bill_of_materials": lines,
        "note": "Not the declared value under Regulation (EU) 2023/1542; needs a verified study.",
    }
    save("carbon_estimate.json", result)
    print(f"[4] carbon calculation runs end to end: {result['kg_co2e_per_kwh']} kg CO2e/kWh "
          f"({'PLACEHOLDER factors - not a real footprint' if placeholder else 'estimate'})")
    return result
