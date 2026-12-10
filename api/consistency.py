"""Consistency checks for battery passports in the GBA pilot format (BatteryPass-12K).

Plain rules, no AI: each one looks for a contradiction inside a single passport, the task
defined in "BatteryPass-12K" (Adewumi et al., arXiv:2604.26986). Rules return issues with the
error type used in the dataset's labels, so they can be scored per type.

    from api.consistency import check
    check(passport_dict)  ->  [{"type": "linked_values", "severity": "error", "field": "...", "message": "..."}, ...]

Severity: "error" for contradictions the dataset labels as nonconformant; "warning" for physics
links (energy vs mass and density, energy vs capacity and voltage). BatteryPass-12K's conformant
variants change energy and voltage freely, so about 2,700 "conformant" passports break those
links: worth a human look, but they don't count against conformance in the score.
"""
from datetime import datetime

CHEMISTRIES = {"LFP", "NMC", "NCM", "NCA", "LMFP", "LMO", "LTO", "LCO", "SODIUM-ION", "NA-ION"}
SERIAL_MAX = 20          # the pilots note "Battery number is limited to 20 symbols only"

# Tolerances, set on the training split only (scripts/import_batterypass12k.py reports both splits).
DENSITY_TOLERANCE = 0.02           # energy density vs energy / mass
ENERGY_TOLERANCE = 0.10            # energy vs rated capacity x nominal voltage
SHARE_TOLERANCE = 0.5              # percentage points


def _num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def _date(s):
    for fmt in ("%d %b %Y", "%b %Y", "%Y-%m-%d", "%Y-%m"):
        try:
            return datetime.strptime(str(s).strip(), fmt)
        except ValueError:
            pass
    return None


def check(doc):
    issues = []

    def add(kind, field, message, severity="error"):
        issues.append({"type": kind, "severity": severity, "field": field, "message": message})

    bi = doc.get("battery_information") or {}
    bom = doc.get("bill_of_materials") or {}
    mats = doc.get("materials") or {}

    # --- wrong_array_length / order of ranges
    volts = bi.get("voltage_V_min_nominal_max")
    if volts is not None:
        if not isinstance(volts, list) or len(volts) != 3:
            add("wrong_array_length", "voltage_V_min_nominal_max", "needs exactly 3 values: min, nominal, max")
            volts = None
        elif not all(_num(v) is not None for v in volts):
            add("invalid_codes", "voltage_V_min_nominal_max", "voltages must be numbers")
            volts = None
        elif not volts[0] < volts[1] <= volts[2]:
            add("unrealistic_data", "voltage_V_min_nominal_max", f"expected min < nominal <= max, got {volts}")
    temps = bi.get("temperature_range_C_min_max")
    if temps is not None:
        if not isinstance(temps, list) or len(temps) != 2:
            add("wrong_array_length", "temperature_range_C_min_max", "needs exactly 2 values: min, max")
        elif all(_num(t) is not None for t in temps) and not (-80 <= temps[0] < temps[1] <= 150):
            add("unrealistic_data", "temperature_range_C_min_max", f"implausible range {temps}")

    # --- unrealistic_data: values that can't be physical
    weight, energy = _num(bi.get("weight_kg")), _num(bi.get("total_energy_kwh"))
    density, capacity = _num(bi.get("energy_density_Wh_per_kg")), _num(bi.get("rated_capacity_Ah"))
    lifetime, cells = _num(bi.get("expected_lifetime")), _num(bi.get("number_of_cells_per_battery"))
    for field, v, lo, hi in [("weight_kg", weight, 0, 50000), ("total_energy_kwh", energy, 0, 10000),
                             ("energy_density_Wh_per_kg", density, 20, 400), ("rated_capacity_Ah", capacity, 0, 100000),
                             ("expected_lifetime", lifetime, 100, 20000),  # cycles
                             ("number_of_cells_per_battery", cells, 0, 100000)]:
        if v is not None and not (lo < v <= hi):
            add("unrealistic_data", field, f"{v} is outside the plausible range ({lo}, {hi}]")

    # --- linked_values: numbers that must agree with each other
    if weight and energy and density and weight > 0 and density > 0:
        expected = energy * 1000 / weight
        if abs(expected - density) / density > DENSITY_TOLERANCE:
            add("linked_values", "energy_density_Wh_per_kg",
                f"{density} Wh/kg, but {energy} kWh / {weight} kg = {expected:.1f} Wh/kg", "warning")
    if energy and capacity and volts and energy > 0:
        expected = capacity * volts[1] / 1000
        if abs(expected - energy) / energy > ENERGY_TOLERANCE:
            add("linked_values", "total_energy_kwh",
                f"{energy} kWh, but {capacity} Ah x {volts[1]} V = {expected:.1f} kWh", "warning")

    # --- invalid_codes
    chem = bi.get("battery_chemistry")
    if chem is not None and str(chem).strip().upper() not in CHEMISTRIES:
        add("invalid_codes", "battery_chemistry", f"unknown chemistry code {chem!r}")
    serial = bi.get("battery_serial_number")
    if serial is not None and (not isinstance(serial, str) or not serial.isalnum()):
        add("invalid_codes", "battery_serial_number", "serial must be letters and digits only")
    elif isinstance(serial, str) and len(serial) > SERIAL_MAX:
        add("invalid_codes", "battery_serial_number", f"longer than the {SERIAL_MAX} symbols some systems accept", "warning")
    for key in ("traceability_level", "interoperability_level", "verification_level"):
        score = (bi.get(key) or {}).get("score") if isinstance(bi.get(key), dict) else None
        if score is not None and score not in ("0/3", "1/3", "2/3", "3/3"):
            add("invalid_codes", key, f"score {score!r} is not one of 0/3 … 3/3")

    # --- conflicting_dates
    start, end = _date(bi.get("tracing_period_start")), _date(bi.get("tracing_period_end"))
    made = _date(bi.get("manufacturing_date"))
    if start and end and start > end:
        add("conflicting_dates", "tracing_period_end", "tracing period ends before it starts")
    if made and start and (made.year, made.month) < (start.year, start.month):
        add("conflicting_dates", "manufacturing_date", "battery made before its materials were traced")

    # --- physical_vs_traced: traced material and supplier shares
    for slot in ("primary_traced_material", "secondary_traced_material"):
        m = mats.get(slot)
        if not isinstance(m, dict):
            continue
        phys, traced = _num(m.get("physical_amount_kg")), _num(m.get("traced_amount_kg"))
        if phys is not None and traced is not None and traced > phys + 1e-9:
            add("physical_vs_traced", f"materials.{slot}.traced_amount_kg",
                f"traced {traced} kg is more than the physical {phys} kg")
        if phys is not None and phys < 0:
            add("unrealistic_data", f"materials.{slot}.physical_amount_kg", "negative amount")
        # the traced part of the physical amount must match the traced suppliers' share
        if _num(m.get("company_share_percent")) is not None:
            traced_share = m["company_share_percent"]
        elif isinstance(m.get("company_shares"), list):
            traced_share = sum(_num(x.get("share_percent")) or 0 for x in m["company_shares"]
                               if isinstance(x, dict) and x.get("traceability") != "not traced")
        else:
            traced_share = None
        if phys and traced is not None and traced_share is not None and phys > 0 \
                and abs(traced / phys * 100 - traced_share) > 1:
            add("physical_vs_traced", f"materials.{slot}.traced_amount_kg",
                f"{traced} of {phys} kg traced is {traced / phys * 100:.0f} %, but traced suppliers hold {traced_share:g} %")
        shares = []
        if _num(m.get("company_share_percent")) is not None:
            shares = [m["company_share_percent"], _num(m.get("other_companies_share_percent")) or 0]
        elif isinstance(m.get("company_shares"), list):
            shares = [_num(s.get("share_percent")) for s in m["company_shares"] if isinstance(s, dict)]
            shares = [x for x in shares if x is not None]
        if shares:
            if any(x < 0 or x > 100 for x in shares):
                add("unrealistic_data", f"materials.{slot}", f"share outside 0–100 %: {shares}")
            elif sum(shares) > 0 and abs(sum(shares) - 100) > SHARE_TOLERANCE:   # all 0 = not traced
                add("linked_values", f"materials.{slot}", f"supplier shares add up to {sum(shares):g} %, not 100 %")
    for key in ("raw_materials_share_percent", "recycled_materials_share_percent", "materials_traceability_in_pilot_percent"):
        v = _num(bom.get(key))
        if v is not None and not (0 <= v <= 100):
            add("unrealistic_data", f"bill_of_materials.{key}", f"{v} is not a percentage")
    return issues


def score(rows):
    """Score against the dataset's labels. rows: dicts with "conformant" (label) and "errors" (count).
    Nonconformant is the positive class; only errors decide, warnings don't."""
    tp = sum(1 for r in rows if not r["conformant"] and r["errors"])
    fp = sum(1 for r in rows if r["conformant"] and r["errors"])
    fn = sum(1 for r in rows if not r["conformant"] and not r["errors"])
    tn = len(rows) - tp - fp - fn

    def f1(hit, miss):
        return 2 * hit / (2 * hit + miss) if hit else 0.0
    nonconf, conf = f1(tp, fp + fn), f1(tn, fn + fp)
    return {"n": len(rows), "accuracy": round((tp + tn) / len(rows), 4) if rows else None,
            "f1_nonconformant": round(nonconf, 4), "f1_conformant": round(conf, 4),
            "macro_f1": round((nonconf + conf) / 2, 4), "false_alarms": fp, "missed": fn}

