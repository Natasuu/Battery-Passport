"""The 15 sample batteries from the hackathon board (Figma, Dec 2026).

Typical, illustrative specs for seeding the demo catalogue, not real products.
13 need a passport; B14 and B15 test the "no passport needed" path of the scope check.
B01 is linked to the pipeline's fictional EBW-P77 pack, whose passport was built from documents.
"""

# id, name, scope-check answers, chemistry, kWh, kg, nominal V (text, number), used in, watch out
SAMPLES = [
    ("B01", "Passenger car pack, long range", dict(battery_type="EV"), "NMC", 77.7, 412, "~370 V", 370,
     "Electric cars", "State of certified energy + capacity exhaustion threshold (EV only)"),
    ("B02", "Compact car pack", dict(battery_type="EV"), "LFP", 60, 400, "~350 V", 350,
     "Electric cars", "No cobalt/nickel, so those recycled-content fields don't apply"),
    ("B03", "Delivery van pack", dict(battery_type="EV"), "NMC", 110, 700, "~400 V", 400,
     "Light commercial vans", "High cycle use: lifetime cycles matter to fleet buyers"),
    ("B04", "Heavy truck pack", dict(battery_type="EV"), "LFP", 400, 2500, "~650 V", 650,
     "E-trucks, buses", "Often multiple packs per vehicle: granularity per pack"),
    ("B05", "E-bike battery", dict(battery_type="LMT", sealed=True), "NMC", 0.5, 2.7, "36 V", 36,
     "E-bikes", "LMT needs state-of-health fields (remaining capacity, power, self-discharge)"),
    ("B06", "E-scooter battery", dict(battery_type="LMT", sealed=True), "NMC", 0.6, 4, "48 V", 48,
     "E-scooters", "Sharing fleets care about cycles and accidents"),
    ("B07", "E-moped swappable battery", dict(battery_type="LMT", sealed=True), "NMC", 2, 10, "48–72 V", 48,
     "E-mopeds, swap stations", "Must stay sealed and ≤25 kg to count as LMT"),
    ("B08", "Home storage unit", dict(battery_type="industrial", has_bms=True, stationary=True), "LFP", 10, 100,
     "~50 V", 50, "Home solar storage", "Stationary + BMS: dynamic health data becomes mandatory"),
    ("B09", "Commercial storage rack", dict(battery_type="industrial", has_bms=True, stationary=True), "LFP", 100,
     900, "~700 V", 700, "Shops, offices, EV chargers", "Round-trip efficiency is key for buyers"),
    ("B10", "Grid storage container", dict(battery_type="industrial", has_bms=True, stationary=True), "LFP", 3000,
     25000, "~1,200 V", 1200, "Utility / grid", "One passport per battery placed on the market: define granularity early"),
    ("B11", "Forklift battery, classic", dict(battery_type="industrial", has_bms=False), "Lead-acid", 30, 1100,
     "48 V", 48, "Forklifts, warehouses", "Lead symbol + lead recycled content (conditional)"),
    ("B12", "Forklift battery, lithium", dict(battery_type="industrial", has_bms=True), "LFP", 24, 350, "48 V", 48,
     "Forklifts, warehouses", "No BMS histogram required if not stationary"),
    ("B13", "Robot / AGV battery", dict(battery_type="industrial", has_bms=True), "NMC", 3, 25, "48 V", 48,
     "Warehouse robots, AGVs", "Just above the 2 kWh threshold: good test case"),
    ("B14", "Portable power station", dict(battery_type="portable"), "LFP", 1.5, 17, "~25 V", 25,
     "Camping, backup power", "Edge case: under 2 kWh, no passport (label rules still apply)"),
    ("B15", "Car starter battery", dict(battery_type="SLI"), "Lead-acid", 0.7, 18, "12 V", 12,
     "Starting combustion cars", "Edge case: SLI is out of passport scope"),
]
