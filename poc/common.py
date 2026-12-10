"""Shared paths and helpers for the battery passport readiness PoC."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
DOCS = ROOT / "docs"
OUT = ROOT / "out"
LONGLIST = DATA / "2026_BatteryPass-Ready_DataAttributeLongList_v3.0.xlsx"

# Column index in the longlist per battery category (sheet "Data attribute longlist_v3.0")
CATEGORIES = {"EV": 3, "LMT": 4, "OTHER_INDUSTRIAL": 5, "SBESS": 6, "INDUSTRIAL_NO_BMS": 7}
REQUIRED_LEVELS = {"M", "(M)", "[M]"}


def save(name, obj):
    OUT.mkdir(exist_ok=True)
    path = OUT / name
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False))
    return path


def load(name):
    return json.loads((OUT / name).read_text())


def clean(value):
    """Collapse whitespace in a spreadsheet cell; None becomes ''."""
    return " ".join(str(value).split()) if value is not None else ""
