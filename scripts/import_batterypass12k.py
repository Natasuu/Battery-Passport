"""Load BatteryPass-12K into the passport database, anonymised, and score the consistency checks.

BatteryPass-12K: Adewumi, Karlsson, Alkhaled, Liwicki (2026), "BatteryPass-12K: The First Dataset
for the Novel Digital Battery Passport Conformance Task", arXiv:2604.26986. CC-BY-4.0.
https://huggingface.co/datasets/RECAT-LTU/batterypass12K (training and validation splits;
the test split is not published).

The passports are synthetic but built from Global Battery Alliance pilots and name real
companies. This project only uses fictional names (CLAUDE.md), so every company, model name and
pilot URL is replaced before anything is stored, and the import fails if one is left.

    python scripts/import_batterypass12k.py                 # download (25 MB) and import
    python scripts/import_batterypass12k.py --zip path.zip  # use a local copy
"""
import argparse
import io
import json
import re
import sys
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from api import db                                    # noqa: E402
from api.consistency import check, score              # noqa: E402

URL = "https://huggingface.co/datasets/RECAT-LTU/batterypass12K/resolve/main/batterypass-12K.zip"
DATASET_PAGE = "https://huggingface.co/datasets/RECAT-LTU/batterypass12K"
CACHE = ROOT / "data" / "batterypass12k" / "batterypass-12K.zip"
META = "batterypass_metadata_training_validation_sets_shuffled.xlsx"

# Real names in the dataset -> fictional ones. Variants of one company share a pseudonym.
COMPANIES = {
    "CATL": "Amberline Cells", "CALB": "Birchway Cells", "Sunwoda": "Cedarpoint Energy",
    "EVE Power": "Deltaforge Power", "EVE": "Deltaforge",
    "FinDreams Battery": "Emberstone Battery", "FinDreams": "Emberstone", "BYD": "Fjordmotive",
    "NIO": "Granite Motors", "SAIC Maxus": "Harbor Vans", "Smart Automobile": "Iris Automobile",
    "Smart": "Iris", "SNAT": "Juniper Mobility", "Nanjing Fuchuang": "Kestrel Mobility",
    "RCS Global": "Lattice Trace", "Circulor": "Meridian Trace", "Circularise": "Nimbus Ledger",
    "Shenzhen Dianlian Technology": "Onyx Data Systems", "TUV Rheinland": "Pinecrest Certification",
    "Shenzhen Precise Testing Technology": "Quartz Testing Lab", "PTL": "Quartz Lab",
    "Botree Recycling": "Ravenmoor Recycling", "Botree": "Ravenmoor",
    # pieces that can show up on their own in free text
    "SAIC": "Harbor", "Maxus": "Harbor Vans", "TUV": "Pinecrest", "Shenxing": "Lumenstride",
}
PATTERN = re.compile(r"(?<![A-Za-z])(" + "|".join(re.escape(k) for k in sorted(COMPANIES, key=len, reverse=True))
                     + r")(?![A-Za-z])")


def anonymise(value, models):
    if isinstance(value, dict):
        return {k: anonymise(v, models) for k, v in value.items()}
    if isinstance(value, list):
        return [anonymise(v, models) for v in value]
    if isinstance(value, str):
        return PATTERN.sub(lambda m: COMPANIES[m.group(1)], value)
    return value


def prepare(doc, models):
    doc = anonymise(doc, models)
    bi = doc.get("battery_information", {})
    pilot = (doc.get("pilot") or {}).get("pilot_id", "Pilot ??")
    if "battery_model" in bi:                     # model names can be real product lines
        bi["battery_model"] = models.setdefault(pilot, f"MODEL-{pilot.split()[-1]}")
    doc["source_url"] = DATASET_PAGE
    return doc


def leaks(doc):
    text = json.dumps(doc)
    return [name for name in COMPANIES if re.search(r"(?<![A-Za-z])" + re.escape(name) + r"(?![A-Za-z])", text)
            and name not in " ".join(COMPANIES.values())]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--zip", type=Path, help="local copy of batterypass-12K.zip")
    ap.add_argument("--db", type=Path, default=ROOT / "passport.db")
    args = ap.parse_args()

    path = args.zip or CACHE
    if not path.exists():
        print(f"Downloading {URL} ...")
        path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(URL, path)

    with zipfile.ZipFile(path) as z:
        sheet = openpyxl.load_workbook(io.BytesIO(z.read(META)), read_only=True).worksheets[0]
        it = sheet.iter_rows(values_only=True)
        head = next(it)
        meta = {r[head.index("filename")]: dict(zip(head, r)) for r in it}
        rows, models, leaked = [], {}, Counter()
        for name in sorted(n for n in z.namelist() if n.endswith(".json")):
            split, label, filename = name.split("/")[-3:]
            doc = prepare(json.loads(z.read(name)), models)
            for n in leaks(doc):
                leaked[n] += 1
            issues = check(doc)
            m = meta.get(filename, {})
            bi = doc.get("battery_information", {})
            num = lambda v: v if isinstance(v, (int, float)) and not isinstance(v, bool) else None   # noqa: E731
            rows.append({
                "id": filename[:-5], "split": split, "conformant": int(label == "conformant"),
                "conformant_group": m.get("conformant_group"), "planted_types": m.get("inconsistency_types"),
                "num_inconsistencies": m.get("num_inconsistencies") or 0,
                "pilot": (doc.get("pilot") or {}).get("pilot_id"), "chemistry": str(bi.get("battery_chemistry")),
                "model": bi.get("battery_model"), "producer": bi.get("battery_producer"),
                "weight_kg": num(bi.get("weight_kg")), "energy_kwh": num(bi.get("total_energy_kwh")),
                "capacity_ah": num(bi.get("rated_capacity_Ah")),
                "errors": sum(i["severity"] == "error" for i in issues),
                "warnings": sum(i["severity"] == "warning" for i in issues),
                "issues": json.dumps(issues), "doc": json.dumps(doc)})

    if leaked:
        sys.exit(f"Stopped: real names left after anonymising: {dict(leaked)}. Nothing was stored.")

    conn = db.connect(args.db)
    db.replace_bp12k(conn, rows)
    print(f"Imported {len(rows)} passports into {args.db} (table bp12k), company names replaced.")
    for split in ("training", "validation"):
        part = [r for r in rows if r["split"] == split]
        print(f"  {split:10} {score(part)}")
        found, planted = Counter(), Counter()
        for r in part:
            if r["planted_types"]:
                types = {i["type"] for i in json.loads(r["issues"]) if i["severity"] == "error"}
                for t in r["planted_types"].split(","):
                    planted[t] += 1
                    found[t] += t in types
        print("             caught per planted type: " + ", ".join(f"{t} {found[t]}/{planted[t]}" for t in sorted(planted)))
    print(f"  warnings (physics links) on conformant passports: "
          f"{sum(1 for r in rows if r['conformant'] and r['warnings'])}")


if __name__ == "__main__":
    main()
