"""Load a pipeline passport into the database: python -m api.seed [path/to/passport.json]"""
import json
import os
import sys
from pathlib import Path

from . import db

ROOT = Path(__file__).resolve().parent.parent

if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "out" / "passport.json"
    conn = db.connect(os.environ.get("PASSPORT_DB", ROOT / "passport.db"))
    serial, version = db.import_passport(conn, json.loads(path.read_text()), by="seed")
    print(f"Loaded {serial} (version {version}) from {path}")
