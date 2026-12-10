"""SQLite storage for battery passports, field review history and live BMS telemetry."""
import datetime as dt
import json
import sqlite3
import threading
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS passports (
    serial      TEXT PRIMARY KEY,           -- unique battery identifier, used in URLs
    dpp_id      TEXT NOT NULL UNIQUE,       -- digitalProductPassportId (urn:uuid:...)
    header      TEXT NOT NULL,              -- JSON
    version     INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fields (
    serial      TEXT NOT NULL REFERENCES passports(serial) ON DELETE CASCADE,
    name        TEXT NOT NULL,              -- Longlist v3.0 technical name
    value       TEXT,                       -- JSON
    unit        TEXT NOT NULL DEFAULT '',
    access      TEXT NOT NULL,              -- public | legitimate_interest | authorities
    status      TEXT NOT NULL,              -- extracted | needs_review | approved | ...
    source      TEXT,                       -- JSON: file, page, quote
    confidence  REAL,
    updated_at  TEXT NOT NULL,
    updated_by  TEXT NOT NULL,
    PRIMARY KEY (serial, name)
);
CREATE TABLE IF NOT EXISTS field_history (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    serial      TEXT NOT NULL REFERENCES passports(serial) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    version     INTEGER NOT NULL,           -- passport version this change produced
    old_value   TEXT, new_value TEXT,
    old_status  TEXT, new_status TEXT,
    changed_by  TEXT NOT NULL,
    changed_at  TEXT NOT NULL,
    comment     TEXT
);
CREATE TABLE IF NOT EXISTS telemetry (
    id                     INTEGER PRIMARY KEY AUTOINCREMENT,
    serial                 TEXT NOT NULL REFERENCES passports(serial) ON DELETE CASCADE,
    recorded_at            TEXT NOT NULL,
    state_of_certified_energy REAL,          -- % (attribute 56)
    remaining_capacity_ah  REAL,             -- Ah  (attribute 52)
    state_of_charge        REAL,             -- %   (feeds the SoC histogram, attribute 57)
    full_cycles            INTEGER,          -- attribute 76
    temperature_c          REAL,             -- feeds the temperature histogram, attribute 80
    event                  TEXT              -- negative event / accident (attribute 84), optional
);
CREATE INDEX IF NOT EXISTS telemetry_serial_time ON telemetry(serial, recorded_at);
CREATE TABLE IF NOT EXISTS web_passports (     -- passports made in the Next.js editor (src/lib/fields.ts keys)
    id          TEXT PRIMARY KEY,
    doc         TEXT NOT NULL,              -- JSON: the editor's Passport object
    visibility  TEXT NOT NULL,              -- JSON: {field key: public | legitimate | authority}
    status      TEXT NOT NULL,              -- draft | published
    updated_at  TEXT NOT NULL               -- the editor's updatedAt, used to resolve sync conflicts
);
CREATE TABLE IF NOT EXISTS bp12k (            -- BatteryPass-12K, anonymised (scripts/import_batterypass12k.py)
    id                  TEXT PRIMARY KEY,       -- file name without .json (the battery serial)
    split               TEXT NOT NULL,          -- training | validation
    conformant          INTEGER NOT NULL,       -- the dataset's label
    conformant_group    TEXT,                   -- how a conformant sample differs from its pilot
    planted_types       TEXT,                   -- comma-separated error types put in by the authors
    num_inconsistencies INTEGER NOT NULL DEFAULT 0,
    pilot               TEXT, chemistry TEXT, model TEXT, producer TEXT,
    weight_kg REAL, energy_kwh REAL, capacity_ah REAL,
    errors              INTEGER NOT NULL,       -- what api/consistency.py found
    warnings            INTEGER NOT NULL,
    issues              TEXT NOT NULL,          -- JSON list
    doc                 TEXT NOT NULL           -- JSON, the passport (GBA pilot format)
);
CREATE TABLE IF NOT EXISTS catalogue (
    id              TEXT PRIMARY KEY,       -- B01 ... B15
    name            TEXT NOT NULL,
    battery_type    TEXT NOT NULL,          -- EV | LMT | industrial | portable | SLI
    category        TEXT,                   -- longlist category, NULL if no passport needed
    chemistry       TEXT NOT NULL,
    energy_kwh      REAL NOT NULL,
    mass_kg         REAL NOT NULL,
    nominal_voltage TEXT NOT NULL,
    used_in         TEXT NOT NULL,
    passport_needed INTEGER NOT NULL,
    note            TEXT,
    serial          TEXT REFERENCES passports(serial)
);
CREATE TABLE IF NOT EXISTS data_requests (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    serial       TEXT NOT NULL REFERENCES passports(serial) ON DELETE CASCADE,
    field        TEXT NOT NULL,             -- canonical technical name
    message      TEXT,
    requester    TEXT,                      -- free text, e.g. company name; optional
    requested_by_role TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'open',   -- open | answered | declined
    created_at   TEXT NOT NULL,
    answered_at  TEXT,
    answer_note  TEXT
);
"""


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


class Connection:
    """One SQLite connection per thread. The API server handles requests on several threads, and a single
    shared sqlite3 connection mixes up their queries. Use it like a sqlite3 connection (execute, with ...)."""

    def __init__(self, path):
        self.path = str(path)
        self._local = threading.local()

    def _conn(self):
        c = getattr(self._local, "conn", None)
        if c is None:
            c = sqlite3.connect(self.path, timeout=30)
            c.row_factory = sqlite3.Row
            c.execute("PRAGMA foreign_keys = ON")
            self._local.conn = c
        return c

    def execute(self, *args):
        return self._conn().execute(*args)

    def executemany(self, *args):
        return self._conn().executemany(*args)

    def executescript(self, script):
        return self._conn().executescript(script)

    def __enter__(self):
        return self._conn().__enter__()

    def __exit__(self, *exc):
        return self._conn().__exit__(*exc)


def connect(path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = Connection(path)
    conn.execute("PRAGMA journal_mode = WAL")      # readers don't wait for a writer
    conn.executescript(SCHEMA)
    return conn


def import_passport(conn, passport, by="import"):
    """Insert or replace a passport in the shape written by step 7 (out/passport.json)."""
    header = dict(passport["header"])
    serial = header["uniqueProductIdentifier"]
    t = now()
    with conn:
        old = conn.execute("SELECT version, created_at FROM passports WHERE serial=?", (serial,)).fetchone()
        version = old["version"] + 1 if old else 1
        header["lastUpdate"] = t
        conn.execute("DELETE FROM fields WHERE serial=?", (serial,))
        conn.execute(
            "INSERT OR REPLACE INTO passports(serial, dpp_id, header, version, created_at, updated_at) "
            "VALUES (?,?,?,?,?,?)",
            (serial, header["digitalProductPassportId"], json.dumps(header), version,
             old["created_at"] if old else t, t))
        conn.executemany(
            "INSERT INTO fields(serial, name, value, unit, access, status, source, confidence, updated_at, updated_by) "
            "VALUES (?,?,?,?,?,?,?,?,?,?)",
            [(serial, name, json.dumps(f.get("value")), f.get("unit") or "", f["access"], f["status"],
              json.dumps(f.get("source")), f.get("confidence"), t, by)
             for name, f in passport["fields"].items()])
    return serial, version


def get_passport(conn, serial):
    return conn.execute("SELECT * FROM passports WHERE serial=?", (serial,)).fetchone()


def list_passports(conn):
    return conn.execute("SELECT * FROM passports ORDER BY serial").fetchall()


def get_fields(conn, serial):
    return conn.execute("SELECT * FROM fields WHERE serial=? ORDER BY name", (serial,)).fetchall()


def get_field(conn, serial, name):
    return conn.execute("SELECT * FROM fields WHERE serial=? AND name=?", (serial, name)).fetchone()


def set_field(conn, serial, name, *, value=..., unit=None, status=None, access=None, source=..., confidence=...,
              by, comment=None):
    """Create or change one field, log it in field_history and bump the passport version.
    Arguments left at their defaults keep the current value (access is needed when the field is new)."""
    old = get_field(conn, serial, name)
    if old is None and access is None:
        raise ValueError("access is needed for a new field")
    keep = lambda new, col, dump=True: (old[col] if old else None) if new is ... else (json.dumps(new) if dump else new)
    row = {"value": keep(value, "value"), "unit": unit if unit is not None else (old["unit"] if old else ""),
           "status": status or old["status"], "access": access or old["access"],
           "source": keep(source, "source"), "confidence": keep(confidence, "confidence", dump=False)}
    t = now()
    with conn:
        # bump the version first: the write lock is then held, so concurrent edits get distinct versions
        conn.execute("UPDATE passports SET version=version+1, updated_at=? WHERE serial=?", (t, serial))
        p = get_passport(conn, serial)
        version = p["version"]
        header = json.loads(p["header"])
        header["lastUpdate"] = t
        conn.execute("INSERT OR REPLACE INTO fields(serial, name, value, unit, access, status, source, confidence, "
                     "updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?)",
                     (serial, name, row["value"], row["unit"], row["access"], row["status"], row["source"],
                      row["confidence"], t, by))
        conn.execute("UPDATE passports SET header=? WHERE serial=?", (json.dumps(header), serial))
        conn.execute("INSERT INTO field_history(serial, name, version, old_value, new_value, old_status, "
                     "new_status, changed_by, changed_at, comment) VALUES (?,?,?,?,?,?,?,?,?,?)",
                     (serial, name, version, old["value"] if old else None, row["value"],
                      old["status"] if old else None, row["status"], by, t, comment))
    return get_field(conn, serial, name)


def set_header(conn, serial, by, **changes):
    """Change header entries (e.g. dppStatus) and bump the version."""
    t = now()
    with conn:
        conn.execute("UPDATE passports SET version=version+1, updated_at=? WHERE serial=?", (t, serial))
        p = get_passport(conn, serial)
        header = {**json.loads(p["header"]), **changes, "lastUpdate": t}
        conn.execute("UPDATE passports SET header=? WHERE serial=?", (json.dumps(header), serial))
        for k, v in changes.items():
            conn.execute("INSERT INTO field_history(serial, name, version, new_value, changed_by, changed_at, comment) "
                         "VALUES (?,?,?,?,?,?,?)", (serial, f"header.{k}", p["version"], json.dumps(v), by, t,
                                                    "header change"))
    return header


def history(conn, serial):
    return conn.execute("SELECT * FROM field_history WHERE serial=? ORDER BY id", (serial,)).fetchall()


def add_telemetry(conn, serial, reading):
    with conn:
        cur = conn.execute(
            "INSERT INTO telemetry(serial, recorded_at, state_of_certified_energy, remaining_capacity_ah, "
            "state_of_charge, full_cycles, temperature_c, event) VALUES (?,?,?,?,?,?,?,?)",
            (serial, reading.get("recorded_at") or now(), reading.get("state_of_certified_energy"),
             reading.get("remaining_capacity_ah"), reading.get("state_of_charge"), reading.get("full_cycles"),
             reading.get("temperature_c"), reading.get("event")))
    return cur.lastrowid


def telemetry(conn, serial, limit=None):
    sql = "SELECT * FROM telemetry WHERE serial=? ORDER BY recorded_at DESC, id DESC"
    args = (serial,)
    if limit:
        sql += " LIMIT ?"
        args += (limit,)
    return conn.execute(sql, args).fetchall()


def add_catalogue_item(conn, item):
    cols = ", ".join(item)
    with conn:
        conn.execute(f"INSERT OR REPLACE INTO catalogue({cols}) VALUES ({', '.join('?' * len(item))})",
                     tuple(item.values()))


def catalogue(conn):
    return conn.execute("SELECT * FROM catalogue ORDER BY id").fetchall()


def add_request(conn, serial, field, message, requester, role):
    with conn:
        cur = conn.execute("INSERT INTO data_requests(serial, field, message, requester, requested_by_role, created_at) "
                           "VALUES (?,?,?,?,?,?)", (serial, field, message, requester, role, now()))
    return get_request(conn, cur.lastrowid)


def get_request(conn, request_id):
    return conn.execute("SELECT * FROM data_requests WHERE id=?", (request_id,)).fetchone()


def requests_for(conn, serial, status=None):
    sql, args = "SELECT * FROM data_requests WHERE serial=?", [serial]
    if status:
        sql, args = sql + " AND status=?", args + [status]
    return conn.execute(sql + " ORDER BY id", args).fetchall()


def close_request(conn, request_id, status, note=None):
    with conn:
        conn.execute("UPDATE data_requests SET status=?, answered_at=?, answer_note=? WHERE id=?",
                     (status, now(), note, request_id))
    return get_request(conn, request_id)


def save_web_passport(conn, doc, visibility):
    with conn:
        conn.execute("INSERT OR REPLACE INTO web_passports(id, doc, visibility, status, updated_at) VALUES (?,?,?,?,?)",
                     (doc["id"], json.dumps(doc), json.dumps(visibility), doc["status"], doc["updatedAt"]))


def web_passports(conn, status=None):
    sql, args = "SELECT * FROM web_passports", ()
    if status:
        sql, args = sql + " WHERE status=?", (status,)
    return conn.execute(sql + " ORDER BY updated_at DESC", args).fetchall()


def get_web_passport(conn, pid):
    return conn.execute("SELECT * FROM web_passports WHERE id=?", (pid,)).fetchone()


def clear_web_passports(conn):
    with conn:
        conn.execute("DELETE FROM web_passports")


BP12K_COLUMNS = ("id", "split", "conformant", "conformant_group", "planted_types", "num_inconsistencies", "pilot",
                 "chemistry", "model", "producer", "weight_kg", "energy_kwh", "capacity_ah", "errors", "warnings",
                 "issues", "doc")


def replace_bp12k(conn, rows):
    with conn:
        conn.execute("DELETE FROM bp12k")
        conn.executemany(f"INSERT INTO bp12k({', '.join(BP12K_COLUMNS)}) VALUES ({', '.join('?' * len(BP12K_COLUMNS))})",
                         [tuple(r[c] for c in BP12K_COLUMNS) for r in rows])


def bp12k_rows(conn, where="", args=(), limit=None, offset=0, columns="*"):
    sql = f"SELECT {columns} FROM bp12k" + (f" WHERE {where}" if where else "") + " ORDER BY split, id"
    if limit is not None:
        sql, args = sql + " LIMIT ? OFFSET ?", (*args, limit, offset)
    return conn.execute(sql, args).fetchall()

