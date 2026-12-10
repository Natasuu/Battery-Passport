"""Send simulated battery management system readings to the passport API.

    python scripts/simulate_bms.py                       # 30 readings for the demo battery
    python scripts/simulate_bms.py --count 200 --delay 1 # slower, for a live demo

Uses only the standard library. The battery ages slowly: state of certified energy and
remaining capacity drop as full cycles go up; one reading reports a thermal event.
"""
import argparse
import datetime as dt
import json
import random
import time
import urllib.request

p = argparse.ArgumentParser()
p.add_argument("--url", default="http://127.0.0.1:8000")
p.add_argument("--serial", default="EBW-P77-26110042")
p.add_argument("--key", default="demo-owner")
p.add_argument("--count", type=int, default=30)
p.add_argument("--delay", type=float, default=0.0, help="seconds between readings")
p.add_argument("--rated-ah", type=float, default=210.0)
a = p.parse_args()

random.seed(42)
start = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=a.count)
cycles = 0
for i in range(a.count):
    cycles += random.randint(0, 2)
    soce = round(100 - cycles * 0.02 - random.uniform(0, 0.3), 2)
    reading = {
        "recorded_at": (start + dt.timedelta(days=i)).isoformat(timespec="seconds"),
        "state_of_certified_energy": soce,
        "remaining_capacity_ah": round(a.rated_ah * soce / 100, 1),
        "state_of_charge": round(random.uniform(15, 95), 1),
        "full_cycles": cycles,
        "temperature_c": round(random.gauss(24, 8), 1),
        "event": "Cell over-temperature warning (simulated)" if i == a.count // 2 else None,
    }
    req = urllib.request.Request(f"{a.url}/passports/{a.serial}/telemetry", data=json.dumps(reading).encode(),
                                 headers={"Content-Type": "application/json", "X-API-Key": a.key}, method="POST")
    with urllib.request.urlopen(req) as r:
        r.read()
    print(f"{reading['recorded_at']}  SOCE {soce:6.2f} %  cycles {cycles:3d}  T {reading['temperature_c']:5.1f} C"
          + ("  EVENT" if reading["event"] else ""))
    time.sleep(a.delay)
