"""Battery passport API (hackathon MVP).

Built from the "Battery Passport MVP – JTBD, batteries, form fields" board:
* provider side: scope check, draft passport, datasheet upload with AI prefill, completeness check with
  a gap list, review, publish with QR code;
* buyer side: catalogue of the 15 sample batteries with readiness %, compare up to 3, request missing data;
* access levels from Art. 77(2) / Annex XIII, with roles as configuration (api/roles.json);
* live BMS telemetry for the dynamic fields.

Run:  uvicorn api.main:app --reload     then open http://127.0.0.1:8000/docs
"""
import io
import json
import os
import re
import uuid
from pathlib import Path
from typing import Any, Literal, Optional

import qrcode
from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import consistency, db, rules
from .catalogue import SAMPLES

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "passport.db"
DEFAULT_PASSPORT = ROOT / "out" / "passport.json"
DEFAULT_ROLES = Path(__file__).resolve().parent / "roles.json"
STATIC = Path(__file__).resolve().parent / "static"
UPLOADS = ROOT / "uploads"
FIELD_STATUSES = Literal["extracted", "needs_review", "approved", "rejected", "missing"]


class FieldUpdate(BaseModel):
    value: Any = Field(None, description="New value. Leave out to keep the current one (for example to approve).")
    unit: Optional[str] = None
    status: Optional[FIELD_STATUSES] = Field(None, description="Usually 'approved' after expert review.")
    comment: Optional[str] = None


class ScopeQuestions(BaseModel):
    battery_type: Literal["EV", "LMT", "industrial", "portable", "SLI"]
    energy_kwh: Optional[float] = Field(None, ge=0)
    mass_kg: Optional[float] = Field(None, ge=0)
    sealed: Optional[bool] = Field(None, description="LMT only: sealed and 25 kg or less counts as LMT")
    has_bms: Optional[bool] = None
    stationary: Optional[bool] = None
    rechargeable: bool = True
    chemistry: str = Field("", description="Optional, e.g. NMC, LFP, Lead-acid: decides conditional fields")


class DraftIn(ScopeQuestions):
    model_id: str = Field(..., description="Model identifier, e.g. EBW-P77")
    serial: Optional[str] = Field(None, description="Unique battery identifier; defaults to the model id")
    granularity: Literal["model", "batch", "item"] = "model"
    manufacturer: Optional[str] = None
    nominal_voltage: Optional[float] = Field(None, ge=0)


class DataRequestIn(BaseModel):
    field: str = Field(..., description="Technical name (e.g. renewableContentShare) or longlist attribute id")
    message: Optional[str] = None
    requester: Optional[str] = Field(None, description="Who is asking, e.g. a company name")


class AnswerIn(BaseModel):
    value: Any = Field(None, description="The value that comes back; it goes into review")
    unit: Optional[str] = None
    decline: bool = False
    note: Optional[str] = None


class Reading(BaseModel):
    recorded_at: Optional[str] = Field(None, description="ISO 8601; defaults to now")
    state_of_certified_energy: Optional[float] = Field(None, ge=0, le=100, description="%")
    remaining_capacity_ah: Optional[float] = Field(None, ge=0)
    state_of_charge: Optional[float] = Field(None, ge=0, le=100, description="%")
    full_cycles: Optional[int] = Field(None, ge=0)
    temperature_c: Optional[float] = Field(None, ge=-60, le=120)
    event: Optional[str] = Field(None, description="Negative event or accident, if any")


def create_app(db_path=None, seed_from=DEFAULT_PASSPORT, roles_file=None, seed_catalogue=True):
    db_path = Path(db_path or os.environ.get("PASSPORT_DB", DEFAULT_DB))
    config = json.loads(Path(roles_file or os.environ.get("DPP_ROLES_FILE", DEFAULT_ROLES)).read_text())
    roles_cfg = config["roles"]
    env_keys = os.environ.get("DPP_API_KEYS")   # JSON object {"key": "role"} to replace the demo keys
    keys = json.loads(env_keys) if env_keys else config["demo_api_keys"]
    conn = db.connect(db_path)

    app = FastAPI(title="Battery passport API (hackathon MVP)", version="0.2.0",
                  description="Demo data for fictional batteries. Not a certified passport service.")

    # ---------- access ----------
    def role(x_api_key: Optional[str] = Header(None, description="Demo keys: demo-recycler, demo-authority, "
                                                "demo-owner. Leave empty for the public view.")):
        if x_api_key is None:
            return "public"
        if x_api_key not in keys:
            raise HTTPException(401, "Unknown API key")
        return keys[x_api_key]

    def require(permission):
        def check(r: str = Depends(role)):
            if permission not in roles_cfg[r]["can"]:
                raise HTTPException(403, f"Your role '{r}' may not {permission.replace('_', ' ')}")
            return r
        return check

    def sees(r, access):
        return access in roles_cfg[r]["sees"]

    # ---------- passport helpers ----------
    def passport_or_404(serial):
        p = db.get_passport(conn, serial)
        if not p:
            raise HTTPException(404, f"No passport for battery {serial}")
        return p

    def field_view(f, r):
        source = json.loads(f["source"] or "null") or {}
        out = {"value": json.loads(f["value"]), "unit": f["unit"],
               "checked": f["status"] in ("approved", "system", "live"),     # "Trust the data" on the board
               "source_document": source.get("file")}
        if r != "public":
            out.update(access=f["access"], status=f["status"], source=source, confidence=f["confidence"],
                       updated_at=f["updated_at"], updated_by=f["updated_by"])
        return out

    def category_of(p):
        return json.loads(p["header"]).get("categoryCode")

    def chemistry_of(serial):
        f = db.get_field(conn, serial, "batteryChemistry")
        return json.loads(f["value"]) if f else ""

    def readiness_for(serial, scope="feb2027"):
        p = passport_or_404(serial)
        category = category_of(p)
        if not category:
            raise HTTPException(409, "Passport has no categoryCode in its header")
        stored = {f["name"]: f["status"] for f in db.get_fields(conn, serial)}
        return rules.readiness(category, stored, live_fields(serial), chemistry=chemistry_of(serial), scope=scope)

    def new_passport(serial, category, granularity, values, by, source_label):
        """Create a draft passport. values: {technical name: (value, unit)}."""
        if db.get_passport(conn, serial):
            raise HTTPException(409, f"A passport for {serial} already exists")
        header = {"dppSchemaVersion": "BatteryPass-Ready Data Attribute Longlist v3.0 (simplified PoC structure)",
                  "dppStatus": "draft", "granularity": granularity,
                  "digitalProductPassportId": f"urn:uuid:{uuid.uuid5(uuid.NAMESPACE_URL, 'demo-dpp/' + serial)}",
                  "uniqueProductIdentifier": serial, "batteryStatus": "original", "categoryCode": category}
        fields = {}
        values = {"uniqueProductIdentifier": (serial, ""), **values}
        for name, (value, unit) in values.items():
            if value is None:
                continue
            attr, canonical = rules.resolve_name(name)
            fields[canonical] = {"value": value, "unit": unit, "access": rules.by_id()[attr]["access"],
                                 "status": "approved", "source": {"file": source_label}, "confidence": 1.0}
        db.import_passport(conn, {"header": header, "fields": fields}, by=by)
        return serial

    def seed():
        if seed_from and Path(seed_from).exists() and not db.list_passports(conn):
            passport = json.loads(Path(seed_from).read_text())
            passport["header"].setdefault("categoryCode", "EV")
            db.import_passport(conn, passport, by="seed")
        if not seed_catalogue or db.catalogue(conn):
            return
        pipeline_serial = json.loads(Path(seed_from).read_text())["header"]["uniqueProductIdentifier"] \
            if seed_from and Path(seed_from).exists() else None
        for (cid, name, answers, chem, kwh, kg, volt_text, volt, used_in, note) in SAMPLES:
            check = rules.scope_check(energy_kwh=kwh, mass_kg=kg, chemistry=chem, **answers)
            serial = None
            if check["passport_needed"]:
                if cid == "B01" and pipeline_serial and db.get_passport(conn, pipeline_serial):
                    serial = pipeline_serial
                else:
                    serial = new_passport(
                        f"DEMO-{cid}", check["category"], "model",
                        {"modelIdentifier": (f"DEMO-{cid}", ""), "batteryCategory": (rules.CATEGORY_LABELS[check["category"]], ""),
                         "batteryChemistry": (chem, ""), "batteryWeight": (kg, "kg"), "nominalVoltage": (volt, "V"),
                         "certifiedUsableBatteryEnergy": (kwh, "kWh")},
                        by="seed", source_label="demo catalogue (illustrative specs, hackathon board)")
            db.add_catalogue_item(conn, {
                "id": cid, "name": name, "battery_type": answers["battery_type"], "category": check["category"],
                "chemistry": chem, "energy_kwh": kwh, "mass_kg": kg, "nominal_voltage": volt_text,
                "used_in": used_in, "passport_needed": int(check["passport_needed"]), "note": note, "serial": serial})

    def catalogue_entry(c):
        out = {k: c[k] for k in c.keys()}
        out["passport_needed"] = bool(c["passport_needed"])
        if c["serial"]:
            s = readiness_for(c["serial"])["summary"]
            p = db.get_passport(conn, c["serial"])
            out.update(dpp_status=json.loads(p["header"])["dppStatus"], ready_percent=s["ready_percent"],
                       ready_incl_review_percent=s["ready_incl_review_percent"], missing_fields=s["missing"],
                       passport_ready=s["complete"], last_update=p["updated_at"], passport_url=f"/p/{c['serial']}")
        return out

    # ---------- general ----------
    # ---------- web app (api/static): the QR link, the catalogue and the provider area ----------
    app.mount("/static", StaticFiles(directory=STATIC), name="static")

    @app.get("/", include_in_schema=False)
    @app.get("/app", include_in_schema=False)
    @app.get("/app/{rest:path}", include_in_schema=False)
    def web_app(rest: str = ""):
        return FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-cache"})

    @app.get("/attributes", tags=["general"])
    def attributes():
        """Longlist v3.0 attributes with readable labels, for showing fields to people."""
        from poc.step7_publish import tech_name
        return [{"id": r["id"], "name": tech_name(r), "label": r["attribute"], "category": r["category"],
                 "subcategory": r["subcategory"], "access": r["access"], "unit": r["unit"],
                 "dynamic": r["dynamic"], "definition": r["definition"]} for r in rules.rules()]

    @app.get("/health", tags=["general"])
    def health():
        return {"status": "ok", "passports": len(db.list_passports(conn)), "catalogue": len(db.catalogue(conn))}

    @app.get("/roles", tags=["general"])
    def list_roles():
        """Who sees what (from api/roles.json)."""
        return roles_cfg

    # ---------- provider: scope check and drafts ----------
    @app.post("/scope-check", tags=["provider"])
    def scope_check(q: ScopeQuestions, include_fields: bool = False):
        """The board's four questions -> does this battery need a passport, and how many fields apply."""
        try:
            result = rules.scope_check(**q.model_dump())
        except ValueError as e:
            raise HTTPException(422, str(e))
        if not include_fields:
            result.pop("fields", None)
        return result

    @app.post("/passports/draft", status_code=201, tags=["provider"])
    def create_draft(body: DraftIn, r: str = Depends(require("create"))):
        """Add a battery model: runs the scope check, then creates a draft passport with the basic specs."""
        try:
            check = rules.scope_check(**body.model_dump(include=set(ScopeQuestions.model_fields)))
        except ValueError as e:
            raise HTTPException(422, str(e))
        if not check["passport_needed"]:
            raise HTTPException(422, {"message": "This battery does not need a passport", "reasons": check["reasons"]})
        serial = new_passport(
            body.serial or body.model_id, check["category"], body.granularity,
            {"modelIdentifier": (body.model_id, ""), "batteryCategory": (check["category_label"], ""),
             "batteryChemistry": (body.chemistry or None, ""), "batteryWeight": (body.mass_kg, "kg"),
             "nominalVoltage": (body.nominal_voltage, "V"), "certifiedUsableBatteryEnergy": (body.energy_kwh, "kWh"),
             "manufacturerPostalAddress": (body.manufacturer, "")},
            by=r, source_label="entered by owner")
        return {"serial": serial, "category": check["category"], **readiness_for(serial)["summary"]}

    @app.post("/passports", status_code=201, tags=["provider"])
    def import_passport(passport: dict, r: str = Depends(require("create"))):
        """Load a passport in the pipeline's out/passport.json shape. Replaces one with the same serial."""
        try:
            passport["header"].setdefault("categoryCode", "EV")
            serial, version = db.import_passport(conn, passport, by=r)
        except (KeyError, TypeError) as e:
            raise HTTPException(422, f"Not a passport in the pipeline's format: missing {e}")
        return {"serial": serial, "version": version}

    # ---------- passports from the Next.js editor ----------
    # The editor keeps its own form (src/lib/fields.ts) and sends the whole passport plus each
    # field's visibility. Values are filtered here, so a role never receives what it may not see.
    WEB_LEVEL = {"public": "public", "legitimate": "legitimate_interest", "authority": "authorities"}

    class WebPassportIn(BaseModel):
        passport: dict[str, Any] = Field(..., description="The editor's Passport object (id, name, scope, values, "
                                                          "sources, status, createdAt, updatedAt)")
        visibility: dict[str, Literal["public", "legitimate", "authority"]]

    def web_view(row, r):
        doc, vis = json.loads(row["doc"]), json.loads(row["visibility"])
        allowed = {k for k, level in vis.items() if sees(r, WEB_LEVEL[level])}   # unknown keys stay hidden
        values = doc.get("values", {})
        doc["values"] = {k: v for k, v in values.items() if k in allowed}
        doc["sources"] = {k: v for k, v in doc.get("sources", {}).items() if k in allowed}
        doc["withheld"] = sorted(k for k in values if k not in allowed)
        doc["role"] = r
        return doc

    @app.put("/web/passports/{pid}", tags=["web app"])
    def save_web_passport(pid: str, body: WebPassportIn, r: str = Depends(require("edit"))):
        """Save a passport from the editor. Last write wins by the editor's updatedAt."""
        doc = body.passport
        if doc.get("id") != pid:
            raise HTTPException(422, "passport.id must match the URL")
        if doc.get("status") not in ("draft", "published") or not isinstance(doc.get("updatedAt"), str):
            raise HTTPException(422, "passport needs status draft|published and updatedAt")
        old = db.get_web_passport(conn, pid)
        if old and old["updated_at"] > doc["updatedAt"]:
            raise HTTPException(409, "The server has a newer version of this passport")
        db.save_web_passport(conn, doc, body.visibility)
        return {"id": pid, "updatedAt": doc["updatedAt"]}

    @app.get("/web/passports", tags=["web app"])
    def list_web_passports(r: str = Depends(role)):
        """Owner: every passport, drafts included. Everyone else: published passports, filtered by role."""
        rows = db.web_passports(conn, None if r == "owner" else "published")
        return [web_view(row, r) for row in rows]

    @app.get("/web/passports/{pid}", tags=["web app"])
    def read_web_passport(pid: str, r: str = Depends(role)):
        """What the QR code opens. Drafts are only visible to the owner."""
        row = db.get_web_passport(conn, pid)
        if not row or (row["status"] != "published" and r != "owner"):
            raise HTTPException(404, f"No published passport {pid}")
        return web_view(row, r)

    @app.delete("/web/passports", tags=["web app"])
    def reset_web_passports(r: str = Depends(require("edit"))):
        """Used by "Reset demo data" in the web app."""
        db.clear_web_passports(conn)
        return {"deleted": True}

    # ---------- BatteryPass-12K and consistency checks ----------
    BP12K_ABOUT = ("BatteryPass-12K (Adewumi et al. 2026, arXiv:2604.26986, CC-BY-4.0), training and validation "
                   "splits. Synthetic passports built from GBA pilots; company and model names replaced with "
                   "fictional ones. Load with: python scripts/import_batterypass12k.py")
    BP12K_LIST = ("id, split, conformant, conformant_group, planted_types, num_inconsistencies, pilot, chemistry, "
                  "model, producer, weight_kg, energy_kwh, capacity_ah, errors, warnings, issues")

    def bp12k_entry(row):
        out = {k: row[k] for k in row.keys() if k not in ("issues", "doc")}
        out["conformant"] = bool(row["conformant"])
        out["planted_types"] = row["planted_types"].split(",") if row["planted_types"] else []
        out["issues"] = json.loads(row["issues"])
        out["checker_says_conformant"] = row["errors"] == 0
        out["agrees_with_label"] = out["checker_says_conformant"] == out["conformant"]
        if "doc" in row.keys():
            out["passport"] = json.loads(row["doc"])
        return out

    @app.get("/bp12k/summary", tags=["consistency"])
    def bp12k_summary():
        """How well the rule-based consistency checks match the dataset's labels, per split and error type."""
        rows = db.bp12k_rows(conn, columns="split, conformant, planted_types, errors, warnings, issues")
        if not rows:
            raise HTTPException(404, "BatteryPass-12K is not loaded. Run: python scripts/import_batterypass12k.py")
        out = {"about": BP12K_ABOUT, "splits": {}}
        for split in sorted({r["split"] for r in rows}):
            part = [r for r in rows if r["split"] == split]
            planted, caught = {}, {}
            for r in part:
                found = {i["type"] for i in json.loads(r["issues"]) if i["severity"] == "error"}
                for t in (r["planted_types"] or "").split(","):
                    if t:
                        planted[t] = planted.get(t, 0) + 1
                        caught[t] = caught.get(t, 0) + (t in found)
            out["splits"][split] = {
                "score": consistency.score(part),
                "caught_per_type": {t: {"caught": caught[t], "planted": planted[t]} for t in sorted(planted)},
                "conformant_with_physics_warnings": sum(1 for r in part if r["conformant"] and r["warnings"])}
        return out

    @app.get("/bp12k/passports", tags=["consistency"])
    def bp12k_list(split: Optional[Literal["training", "validation"]] = None,
                   label: Optional[Literal["conformant", "nonconformant"]] = None,
                   result: Optional[Literal["agree", "false_alarm", "missed"]] = Query(
                       None, description="false_alarm: labelled conformant, checker found errors; "
                                         "missed: labelled nonconformant, checker found none"),
                   error_type: Optional[str] = Query(None, description="a planted type, e.g. linked_values"),
                   pilot: Optional[str] = Query(None, description="e.g. Pilot 01"),
                   limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0)):
        where, args = [], []
        if split:
            where.append("split = ?"); args.append(split)                       # noqa: E702
        if label:
            where.append("conformant = ?"); args.append(int(label == "conformant"))  # noqa: E702
        if result == "agree":
            where.append("(conformant = 1) = (errors = 0)")
        elif result == "false_alarm":
            where.append("conformant = 1 AND errors > 0")
        elif result == "missed":
            where.append("conformant = 0 AND errors = 0")
        if error_type:
            where.append("(',' || planted_types || ',') LIKE ?"); args.append(f"%,{error_type},%")  # noqa: E702
        if pilot:
            where.append("pilot = ?"); args.append(pilot)                       # noqa: E702
        clause = " AND ".join(where)
        total = conn.execute("SELECT count(*) FROM bp12k" + (f" WHERE {clause}" if clause else ""), args).fetchone()[0]
        rows = db.bp12k_rows(conn, clause, tuple(args), limit, offset, columns=BP12K_LIST)
        return {"total": total, "limit": limit, "offset": offset, "items": [bp12k_entry(r) for r in rows]}

    @app.get("/bp12k/passports/{pid}", tags=["consistency"])
    def bp12k_one(pid: str):
        rows = db.bp12k_rows(conn, "id = ?", (pid,))
        if not rows:
            raise HTTPException(404, f"No BatteryPass-12K passport {pid}")
        return bp12k_entry(rows[0])

    @app.post("/check", tags=["consistency"])
    def check_passport(passport: dict[str, Any]):
        """Check one passport in the GBA pilot format (as in BatteryPass-12K) for internal contradictions."""
        issues = consistency.check(passport)
        return {"conformant": not any(i["severity"] == "error" for i in issues), "issues": issues}

    @app.post("/extract", tags=["provider"])
    async def extract(file: UploadFile = File(..., description="PDF: datasheet, safety data sheet, declaration "
                                                               "of conformity, ..."),
                      method: Literal["auto", "rules", "llm"] = "auto"):
        """Read one PDF and return the values found, keyed by technical name. Stores nothing.
        Used by the web app's editor, which keeps its passports in the browser and in a database.
        method=auto uses Claude when ANTHROPIC_API_KEY is set, the rule extractor otherwise."""
        import tempfile
        from poc.step2_documents import parse
        from poc.step3_extract import resolve, rules_extract
        name = Path(file.filename or "upload.pdf").name
        if not name.lower().endswith(".pdf"):
            raise HTTPException(415, "Only PDF documents are supported")
        if method == "auto":
            method = "llm" if os.environ.get("ANTHROPIC_API_KEY") else "rules"
        if method == "llm" and not os.environ.get("ANTHROPIC_API_KEY"):
            raise HTTPException(503, "Set ANTHROPIC_API_KEY to use method=llm")
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / name
            path.write_bytes(await file.read())
            try:
                doc = parse(path)
            except Exception as e:
                raise HTTPException(422, f"Could not read the PDF: {e}")
        if doc["ocr_needed"]:
            raise HTTPException(422, "The PDF has no text layer (scanned); OCR is not supported yet")
        if method == "llm":
            from poc.step3_llm import llm_extract
            found = llm_extract([doc], rules.rules())
        else:
            found = rules_extract([doc])
        fields = {}
        for attr, f in resolve(found).items():
            _, canonical = rules.resolve_name(attr)
            src = f.get("source") or {}
            fields[canonical] = {"value": f["value"], "unit": f["unit"], "status": f["status"],
                                 "confidence": f.get("confidence"), "file": src.get("file", name),
                                 "page": src.get("page"), "quote": src.get("quote")}
        return {"document": name, "type": doc["type"], "method": method, "fields": fields}

    @app.post("/passports/{serial}/documents", tags=["provider"])
    async def upload_document(serial: str, file: UploadFile = File(..., description="PDF: datasheet, safety data "
                                                                     "sheet, declaration of conformity, ..."),
                              method: Literal["rules", "llm"] = "rules", r: str = Depends(require("upload"))):
        """Upload a document and prefill fields from it. Approved fields are never overwritten.
        method=llm uses Claude (needs ANTHROPIC_API_KEY); rules only knows the sample documents' layout."""
        from poc.step2_documents import parse
        from poc.step3_extract import resolve, rules_extract
        passport_or_404(serial)
        name = Path(file.filename or "upload.pdf").name
        if not name.lower().endswith(".pdf"):
            raise HTTPException(415, "Only PDF documents are supported")
        folder = UPLOADS / re.sub(r"[^\w.-]", "_", serial)
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / name
        path.write_bytes(await file.read())
        try:
            doc = parse(path)
        except Exception as e:
            raise HTTPException(422, f"Could not read the PDF: {e}")
        if doc["ocr_needed"]:
            raise HTTPException(422, "The PDF has no text layer (scanned); OCR is not supported yet")
        if method == "llm":
            if not os.environ.get("ANTHROPIC_API_KEY"):
                raise HTTPException(503, "Set ANTHROPIC_API_KEY to use method=llm")
            from poc.step3_llm import llm_extract
            found = llm_extract([doc], rules.rules())
        else:
            found = rules_extract([doc])
        prefilled, kept = [], []
        for attr, f in sorted(resolve(found).items()):
            _, canonical = rules.resolve_name(attr)
            current = db.get_field(conn, serial, canonical)
            if current and current["status"] == "approved":
                kept.append(canonical)
                continue
            db.set_field(conn, serial, canonical, value=f["value"], unit=f["unit"], status=f["status"],
                         access=rules.by_id()[int(attr)]["access"], source=f["source"], confidence=f["confidence"],
                         by=f"{r} (upload {method})", comment=f"prefilled from {name}")
            prefilled.append({"name": canonical, "value": f["value"], "unit": f["unit"], "status": f["status"]})
        return {"document": name, "type": doc["type"], "method": method, "prefilled": prefilled,
                "kept_approved": kept, "readiness": readiness_for(serial)["summary"]}

    # ---------- passports ----------
    @app.get("/passports", tags=["passport"])
    def list_all():
        return [{"serial": p["serial"], "digitalProductPassportId": p["dpp_id"], "version": p["version"],
                 "categoryCode": category_of(p), "dppStatus": json.loads(p["header"]).get("dppStatus"),
                 "updated_at": p["updated_at"]} for p in db.list_passports(conn)]

    @app.get("/passports/{serial}", name="read_passport", tags=["passport"])
    def read_passport(serial: str, r: str = Depends(role)):
        """The passport as your role may see it (Art. 77(2) access levels)."""
        p = passport_or_404(serial)
        fields = {f["name"]: field_view(f, r) for f in db.get_fields(conn, serial) if sees(r, f["access"])}
        fields.update({k: v for k, v in live_fields(serial).items() if sees(r, v["access"])})
        return {"role": r, "version": p["version"], "header": json.loads(p["header"]), "fields": fields}

    @app.get("/passports/{serial}/fields/{name}", tags=["passport"])
    def read_field(serial: str, name: str, r: str = Depends(role)):
        passport_or_404(serial)
        f = db.get_field(conn, serial, name)
        if not f:
            raise HTTPException(404, f"No field {name}")
        if not sees(r, f["access"]):
            raise HTTPException(403, f"Field {name} is restricted to '{f['access']}'")
        return field_view(f, r)

    @app.get("/passports/{serial}/readiness", tags=["passport"])
    def read_readiness(serial: str, scope: Literal["feb2027", "all"] = "feb2027"):
        """Completeness check against the Feb 2027 fields, with a gap list and who owns each gap. Public,
        so buyers can see readiness; it shows field names, never values."""
        result = readiness_for(serial, scope)
        open_requests = {}
        for q in db.requests_for(conn, serial, status="open"):
            open_requests[q["field"]] = open_requests.get(q["field"], 0) + 1
        for g in result["gaps"]:
            g["open_requests"] = open_requests.get(g["name"], 0)
        return result

    @app.post("/passports/{serial}/publish", tags=["provider"])
    def publish(serial: str, force: bool = False, r: str = Depends(require("publish"))):
        """Publish once every Feb 2027 field is filled and reviewed. force=true publishes a demo anyway."""
        s = readiness_for(serial)
        if not s["summary"]["complete"] and not force:
            raise HTTPException(409, {"message": "Not all Feb 2027 fields are filled and reviewed",
                                      "summary": s["summary"],
                                      "gaps": [{"name": g["name"], "status": g["status"], "owner": g["owner"]}
                                               for g in s["gaps"]]})
        header = db.set_header(conn, serial, r, dppStatus="published" if s["summary"]["complete"]
                               else "published_with_gaps (demo)")
        return {"serial": serial, "dppStatus": header["dppStatus"], "passport_url": f"/p/{serial}",
                "qr": f"/passports/{serial}/qr", **s["summary"]}

    # ---------- review ----------
    @app.patch("/passports/{serial}/fields/{name}", tags=["review"])
    def update_field(serial: str, name: str, body: FieldUpdate, r: str = Depends(require("edit"))):
        """Correct, approve or fill a field. Every change is kept in the history with a new passport version."""
        passport_or_404(serial)
        hit = rules.resolve_name(name)
        if not hit:
            raise HTTPException(404, f"{name} is not a longlist attribute")
        attr, canonical = hit
        sent = body.model_dump(exclude_unset=True)
        if not sent.keys() - {"comment"}:
            raise HTTPException(422, "Send at least one of value, unit, status")
        existing = db.get_field(conn, serial, canonical)
        if not existing and "value" not in sent:
            raise HTTPException(422, f"{canonical} has no value yet; send one")
        f = db.set_field(conn, serial, canonical, value=sent.get("value", ...), unit=body.unit,
                         status=body.status or (None if existing else "approved"),
                         access=None if existing else rules.by_id()[attr]["access"],
                         source=... if existing else {"file": "entered by owner"}, by=r, comment=body.comment)
        return {"name": canonical, **field_view(f, r)}

    @app.get("/passports/{serial}/review-queue", tags=["review"])
    def review_queue(serial: str, r: str = Depends(require("edit"))):
        """Fields an expert still has to check, lowest confidence first."""
        passport_or_404(serial)
        todo = [f for f in db.get_fields(conn, serial) if f["status"] == "needs_review"]
        todo.sort(key=lambda f: f["confidence"] or 0)
        return [{"name": f["name"], **field_view(f, r)} for f in todo]

    @app.get("/passports/{serial}/history", tags=["review"])
    def read_history(serial: str, r: str = Depends(require("view_history"))):
        passport_or_404(serial)
        return [{**dict(h), "old_value": json.loads(h["old_value"] or "null"),
                 "new_value": json.loads(h["new_value"] or "null")} for h in db.history(conn, serial)]

    # ---------- buyer: catalogue, compare, requests ----------
    @app.get("/catalogue", tags=["buyer"])
    def list_catalogue(category: Optional[str] = Query(None, description="EV, LMT, OTHER_INDUSTRIAL, SBESS, "
                                                                          "INDUSTRIAL_NO_BMS"),
                       chemistry: Optional[str] = None, min_kwh: Optional[float] = None,
                       max_kwh: Optional[float] = None, passport_ready: Optional[bool] = None,
                       min_ready_percent: Optional[float] = None):
        """The sample batteries with readiness %. Filters combine."""
        out = []
        for c in db.catalogue(conn):
            if category and (c["category"] or "").upper() != category.upper():
                continue
            if chemistry and chemistry.lower() not in c["chemistry"].lower():
                continue
            if min_kwh is not None and c["energy_kwh"] < min_kwh or max_kwh is not None and c["energy_kwh"] > max_kwh:
                continue
            e = catalogue_entry(c)
            if passport_ready is not None and e.get("passport_ready", False) != passport_ready:
                continue
            if min_ready_percent is not None and e.get("ready_percent", -1) < min_ready_percent:
                continue
            out.append(e)
        return out

    @app.get("/catalogue/compare", tags=["buyer"])
    def compare(ids: str = Query(..., description="Up to 3 catalogue ids, comma separated, e.g. B01,B02,B05")):
        """Side by side: specs, readiness and the public passport fields (what a buyer may see)."""
        wanted = [i.strip().upper() for i in ids.split(",") if i.strip()]
        if not 1 <= len(wanted) <= 3:
            raise HTTPException(422, "Compare 1 to 3 batteries")
        items = {c["id"]: c for c in db.catalogue(conn)}
        missing = [i for i in wanted if i not in items]
        if missing:
            raise HTTPException(404, f"Unknown catalogue ids: {', '.join(missing)}")
        result = []
        for i in wanted:
            e = catalogue_entry(items[i])
            e["fields"] = read_passport(items[i]["serial"], "public")["fields"] if items[i]["serial"] else {}
            result.append(e)
        names = sorted(set().union(*(e["fields"] for e in result)))
        rows = {n: [e["fields"].get(n, {}).get("value") for e in result] for n in names}
        return {"batteries": result, "rows": rows}

    @app.post("/passports/{serial}/requests", status_code=201, tags=["buyer"])
    def request_data(serial: str, body: DataRequestIn, r: str = Depends(role)):
        """'Request missing data' on any field: lands in the provider's gap list. Anyone may ask."""
        passport_or_404(serial)
        hit = rules.resolve_name(body.field)
        if not hit:
            raise HTTPException(422, f"{body.field} is not a longlist attribute")
        return dict(db.add_request(conn, serial, hit[1], body.message, body.requester, r))

    @app.get("/passports/{serial}/requests", tags=["provider"])
    def list_requests(serial: str, status: Optional[Literal["open", "answered", "declined"]] = None,
                      r: str = Depends(require("answer_requests"))):
        passport_or_404(serial)
        return [dict(q) for q in db.requests_for(conn, serial, status)]

    @app.post("/requests/{request_id}/answer", tags=["provider"])
    def answer_request(request_id: int, body: AnswerIn, r: str = Depends(require("answer_requests"))):
        """Answer with a value (it goes into review) or decline with a note."""
        q = db.get_request(conn, request_id)
        if not q:
            raise HTTPException(404, "No such request")
        if q["status"] != "open":
            raise HTTPException(409, f"Request is already {q['status']}")
        if body.decline:
            return dict(db.close_request(conn, request_id, "declined", body.note))
        if body.value is None:
            raise HTTPException(422, "Send a value, or decline=true")
        attr, name = rules.resolve_name(q["field"])
        exists = db.get_field(conn, q["serial"], name)
        db.set_field(conn, q["serial"], name, value=body.value, unit=body.unit, status="needs_review",
                     access=None if exists else rules.by_id()[attr]["access"],
                     source={"file": f"answer to data request #{request_id}", "note": body.note},
                     confidence=None, by=r, comment=f"data request #{request_id}")
        return dict(db.close_request(conn, request_id, "answered", body.note))

    # ---------- live data ----------
    @app.post("/passports/{serial}/telemetry", status_code=201, tags=["live data"])
    def post_reading(serial: str, reading: Reading, r: str = Depends(require("post_telemetry"))):
        """One reading from the battery management system."""
        passport_or_404(serial)
        return {"id": db.add_telemetry(conn, serial, reading.model_dump())}

    @app.get("/passports/{serial}/telemetry", tags=["live data"])
    def read_telemetry(serial: str, limit: int = 100, r: str = Depends(require("view_telemetry"))):
        passport_or_404(serial)
        return [dict(t) for t in db.telemetry(conn, serial, limit=min(limit, 1000))]

    def live_fields(serial):
        """Dynamic fields computed from telemetry (Longlist v3.0 attributes 52, 56, 57, 76, 80, 84)."""
        rows = db.telemetry(conn, serial)
        if not rows:
            return {}
        latest = lambda col: next((t[col] for t in rows if t[col] is not None), None)
        src = {"file": "BMS telemetry", "telemetry_readings": len(rows), "latest_reading": rows[0]["recorded_at"]}
        out = {}

        def put(name, value, unit):
            if value is not None:
                out[name] = {"value": value, "unit": unit, "access": "legitimate_interest", "status": "live",
                             "checked": True, "source_document": "BMS telemetry", "source": src}

        put("stateOfCertifiedEnergy", latest("state_of_certified_energy"), "%")
        put("remainingCapacity", latest("remaining_capacity_ah"), "Ah")
        put("numberOfChargingCycles", latest("full_cycles"), "")
        put("stateOfChargeHistogram", histogram([t["state_of_charge"] for t in rows], 0, 100, 10), "% of readings")
        put("environmentalConditionHistogramSet",
            histogram([t["temperature_c"] for t in rows], -20, 60, 10), "% of readings")
        events = [{"recorded_at": t["recorded_at"], "event": t["event"]} for t in rows if t["event"]]
        put("negativeEvents", events or None, "")
        return out

    # ---------- QR and passport page ----------
    def public_url(request, serial):
        base = os.environ.get("PUBLIC_BASE_URL")
        return f"{base.rstrip('/')}/p/{serial}" if base else str(request.url_for("passport_page", serial=serial))

    @app.get("/passports/{serial}/qr", response_class=Response, responses={200: {"content": {"image/png": {}}}},
             tags=["passport"])
    def qr(serial: str, request: Request):
        """QR code for the label. It opens the passport page. Set PUBLIC_BASE_URL when behind a proxy."""
        passport_or_404(serial)
        url = public_url(request, serial)
        buf = io.BytesIO()
        qrcode.make(url).save(buf, format="PNG")
        return Response(buf.getvalue(), media_type="image/png", headers={"X-Passport-URL": url})

    @app.get("/p/{serial}", response_class=HTMLResponse, name="passport_page", tags=["passport"])
    def passport_page(serial: str):
        """The passport page the QR code opens (the web app's passport view)."""
        passport_or_404(serial)
        return FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-cache"})

    seed()
    app.state.conn = conn
    return app


def histogram(values, lo, hi, step):
    """Share of readings per bin, e.g. {'20..30': 12.5}. Values outside [lo, hi) go to the edge bins."""
    values = [v for v in values if v is not None]
    if not values:
        return None
    bins = {f"{start}..{start + step}": 0 for start in range(lo, hi, step)}
    for v in values:
        start = min(max(lo, int((v - lo) // step) * step + lo), hi - step)
        bins[f"{start}..{start + step}"] += 1
    return {k: round(100 * n / len(values), 1) for k, n in bins.items()}


app = create_app()
