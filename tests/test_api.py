"""API tests: python -m pytest -q"""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.main import create_app, histogram

ROOT = Path(__file__).resolve().parent.parent
SERIAL = "EBW-P77-26110042"
MAKER = {"X-API-Key": "demo-manufacturer"}
RECYCLER = {"X-API-Key": "demo-recycler"}
AUTHORITY = {"X-API-Key": "demo-authority"}


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(db_path=tmp_path / "test.db"))


def test_seeded_from_pipeline_output(client):
    health = client.get("/health").json()
    assert health["passports"] == 13 and health["catalogue"] == 15     # B01 = pipeline battery, B02-B13 drafts
    assert SERIAL in [p["serial"] for p in client.get("/passports").json()]


def test_public_view_hides_restricted_fields_and_metadata(client):
    body = client.get(f"/passports/{SERIAL}").json()
    assert body["role"] == "public"
    assert "batteryChemistry" in body["fields"]
    assert "dismantlingInformation" not in body["fields"]          # legitimate interest only
    assert set(body["fields"]["batteryChemistry"]) == {"value", "unit", "checked", "source_document"}


def test_roles_see_more(client):
    counts = [len(client.get(f"/passports/{SERIAL}", headers=h).json()["fields"]) for h in ({}, RECYCLER, AUTHORITY)]
    assert counts[0] < counts[1] <= counts[2]


def test_restricted_field_and_bad_key(client):
    assert client.get(f"/passports/{SERIAL}/fields/dismantlingInformation").status_code == 403
    assert client.get(f"/passports/{SERIAL}/fields/dismantlingInformation", headers=RECYCLER).status_code == 200
    assert client.get(f"/passports/{SERIAL}", headers={"X-API-Key": "nope"}).status_code == 401
    assert client.get("/passports/UNKNOWN").status_code == 404


def test_review_approve_and_history(client):
    queue = client.get(f"/passports/{SERIAL}/review-queue", headers=MAKER).json()
    assert queue and all(f["status"] == "needs_review" for f in queue)
    name = queue[0]["name"]
    assert client.patch(f"/passports/{SERIAL}/fields/{name}", json={"status": "approved"}).status_code == 403
    r = client.patch(f"/passports/{SERIAL}/fields/{name}", headers=MAKER,
                     json={"status": "approved", "comment": "checked against datasheet v3"})
    assert r.status_code == 200 and r.json()["status"] == "approved"
    assert name not in [f["name"] for f in client.get(f"/passports/{SERIAL}/review-queue", headers=MAKER).json()]
    assert client.get(f"/passports/{SERIAL}").json()["version"] == 2
    hist = client.get(f"/passports/{SERIAL}/history", headers=AUTHORITY).json()
    assert hist[-1]["name"] == name and hist[-1]["old_status"] == "needs_review"
    assert hist[-1]["new_value"] == hist[-1]["old_value"]          # approve keeps the value


def test_correct_value(client):
    r = client.patch(f"/passports/{SERIAL}/fields/batteryWeight", headers=MAKER,
                     json={"value": 411.5, "status": "approved"})
    assert r.json()["value"] == 411.5
    assert client.patch(f"/passports/{SERIAL}/fields/batteryWeight", headers=MAKER, json={}).status_code == 422


def test_telemetry_fills_live_fields(client):
    for i, (soc, temp) in enumerate([(20, 10), (55, 25), (90, 30)]):
        r = client.post(f"/passports/{SERIAL}/telemetry", headers=MAKER, json={
            "recorded_at": f"2026-12-0{i + 1}T10:00:00+00:00", "state_of_certified_energy": 99.5 - i,
            "remaining_capacity_ah": 209 - i, "state_of_charge": soc, "full_cycles": 10 + i,
            "temperature_c": temp, "event": "test event" if i == 1 else None})
        assert r.status_code == 201
    assert client.post(f"/passports/{SERIAL}/telemetry", json={"state_of_charge": 50}).status_code == 403
    assert client.post(f"/passports/{SERIAL}/telemetry", headers=MAKER,
                       json={"state_of_charge": 150}).status_code == 422
    f = client.get(f"/passports/{SERIAL}", headers=RECYCLER).json()["fields"]
    assert f["stateOfCertifiedEnergy"]["value"] == 97.5             # latest reading
    assert f["numberOfChargingCycles"]["value"] == 12
    assert f["negativeEvents"]["value"][0]["event"] == "test event"
    assert sum(f["stateOfChargeHistogram"]["value"].values()) == pytest.approx(100, abs=0.2)
    assert "stateOfCertifiedEnergy" not in client.get(f"/passports/{SERIAL}").json()["fields"]


def test_qr_png(client):
    r = client.get(f"/passports/{SERIAL}/qr")
    assert r.headers["content-type"] == "image/png" and r.content[:4] == b"\x89PNG"
    assert r.headers["x-passport-url"].endswith(f"/p/{SERIAL}")
    page = client.get(f"/p/{SERIAL}")
    assert page.status_code == 200 and "<script" in page.text
    assert client.get("/p/UNKNOWN").status_code == 404
    assert client.get("/static/app.js").status_code == 200


def test_attributes_have_labels(client):
    listed = client.get("/attributes").json()
    attrs = {a["name"]: a for a in listed}
    assert attrs["batteryWeight"]["label"] == "Battery mass" and len(listed) == 84


def test_histogram_edges():
    h = histogram([-50, 0, 99, 100], 0, 100, 50)
    assert h == {"0..50": 50.0, "50..100": 50.0}


# ---------- board flows ----------

@pytest.mark.parametrize("answers, needed, category", [
    ({"battery_type": "EV"}, True, "EV"),
    ({"battery_type": "LMT", "sealed": True, "mass_kg": 2.7}, True, "LMT"),
    ({"battery_type": "LMT", "sealed": True, "mass_kg": 30, "energy_kwh": 5, "has_bms": True}, True,
     "OTHER_INDUSTRIAL"),                                               # over 25 kg: not LMT
    ({"battery_type": "industrial", "energy_kwh": 10, "has_bms": True, "stationary": True}, True, "SBESS"),
    ({"battery_type": "industrial", "energy_kwh": 30, "has_bms": False}, True, "INDUSTRIAL_NO_BMS"),
    ({"battery_type": "industrial", "energy_kwh": 1.5}, False, None),
    ({"battery_type": "portable"}, False, None),
    ({"battery_type": "SLI"}, False, None),
])
def test_scope_check(client, answers, needed, category):
    r = client.post("/scope-check", json=answers).json()
    assert r["passport_needed"] is needed and r["category"] == category
    if needed:
        assert r["required_fields"] == sum(r["breakdown"].values()) > 30


def test_scope_check_chemistry_changes_conditional_fields(client):
    nmc = client.post("/scope-check?include_fields=true", json={"battery_type": "EV", "chemistry": "NMC"}).json()
    lead = client.post("/scope-check?include_fields=true", json={"battery_type": "EV", "chemistry": "Lead-acid"}).json()
    assert nmc["required_fields"] > 0 and lead["required_fields"] > 0
    assert client.post("/scope-check", json={"battery_type": "industrial"}).status_code == 422


def test_catalogue_and_filters(client):
    items = client.get("/catalogue").json()
    assert [i["id"] for i in items][:2] == ["B01", "B02"] and len(items) == 15
    b01 = items[0]
    assert b01["serial"] == SERIAL and b01["ready_percent"] > items[1]["ready_percent"]
    assert {i["id"] for i in items if not i["passport_needed"]} == {"B14", "B15"}
    lmt = client.get("/catalogue", params={"category": "LMT"}).json()
    assert {i["id"] for i in lmt} == {"B05", "B06", "B07"}
    assert {i["id"] for i in client.get("/catalogue", params={"chemistry": "lead"}).json()} == {"B11", "B15"}
    assert {i["id"] for i in client.get("/catalogue", params={"min_kwh": 100, "max_kwh": 400}).json()} == {"B03", "B04", "B09"}


def test_compare(client):
    r = client.get("/catalogue/compare", params={"ids": "B01,B02,B05"}).json()
    assert [b["id"] for b in r["batteries"]] == ["B01", "B02", "B05"]
    assert r["rows"]["batteryChemistry"][1] == "LFP"
    assert client.get("/catalogue/compare", params={"ids": "B01,B02,B03,B04"}).status_code == 422
    assert client.get("/catalogue/compare", params={"ids": "B99"}).status_code == 404


def test_readiness_gap_list(client):
    r = client.get(f"/passports/{SERIAL}/readiness").json()
    s = r["summary"]
    assert s["required_fields"] == 57 and not s["complete"]
    missing = {g["name"] for g in r["gaps"] if g["status"] == "missing"}
    assert "renewableContentShare" in missing
    assert next(g for g in r["gaps"] if g["name"] == "renewableContentShare")["owner"].startswith("suppliers")


def test_request_missing_data_round_trip(client):
    r = client.post(f"/passports/{SERIAL}/requests", json={"field": "renewableContentShare",
                                                           "message": "Needed for our tender", "requester": "Buyer GmbH"})
    assert r.status_code == 201
    req = r.json()
    gaps = {g["name"]: g for g in client.get(f"/passports/{SERIAL}/readiness").json()["gaps"]}
    assert gaps["renewableContentShare"]["open_requests"] == 1
    assert client.get(f"/passports/{SERIAL}/requests").status_code == 403
    assert [q["id"] for q in client.get(f"/passports/{SERIAL}/requests", headers=MAKER).json()] == [req["id"]]
    a = client.post(f"/requests/{req['id']}/answer", headers=MAKER, json={"value": 4.5, "unit": "%"})
    assert a.json()["status"] == "answered"
    f = client.get(f"/passports/{SERIAL}/fields/renewableContentShare", headers=MAKER).json()
    assert f["value"] == 4.5 and f["status"] == "needs_review"          # comes back into review
    assert client.post(f"/requests/{req['id']}/answer", headers=MAKER, json={"value": 1}).status_code == 409
    assert client.post(f"/passports/{SERIAL}/requests", json={"field": "noSuchField"}).status_code == 422


def test_provider_flow_draft_upload_publish(client):
    d = client.post("/passports/draft", headers=MAKER, json={
        "battery_type": "EV", "model_id": "EBW-P78", "chemistry": "NMC", "energy_kwh": 80, "mass_kg": 420})
    assert d.status_code == 201 and d.json()["category"] == "EV"
    before = d.json()["ready_percent"]
    assert client.post("/passports/draft", headers=MAKER, json={"battery_type": "SLI", "model_id": "X"}).status_code == 422
    assert client.post("/passports/draft", headers=MAKER, json={"battery_type": "EV", "model_id": "EBW-P78"}).status_code == 409
    with open("docs/pack-datasheet-v3.pdf", "rb") as fh:
        up = client.post("/passports/EBW-P78/documents", headers=MAKER,
                         files={"file": ("pack-datasheet-v3.pdf", fh, "application/pdf")})
    assert up.status_code == 200, up.text
    body = up.json()
    names = {f["name"] for f in body["prefilled"]}
    assert "nominalVoltage" in names and "batteryWeight" in body["kept_approved"]   # entered value kept
    assert body["readiness"]["ready_incl_review_percent"] > before
    with open("docs/pack-datasheet-v3.pdf", "rb") as fh:
        assert client.post("/passports/EBW-P78/documents", files={"file": ("x.pdf", fh)}).status_code == 403
    p = client.post("/passports/EBW-P78/publish", headers=MAKER)
    assert p.status_code == 409 and p.json()["detail"]["gaps"]
    forced = client.post("/passports/EBW-P78/publish?force=true", headers=MAKER).json()
    assert forced["dppStatus"].startswith("published_with_gaps")


def test_owner_can_fill_missing_field(client):
    r = client.patch(f"/passports/{SERIAL}/fields/renewableContentShare", headers=MAKER, json={"value": 3, "unit": "%"})
    assert r.status_code == 200 and r.json()["status"] == "approved"
    assert client.patch(f"/passports/{SERIAL}/fields/notAField", headers=MAKER, json={"value": 1}).status_code == 404


def test_roles_come_from_config(client):
    roles = client.get("/roles").json()
    assert roles["authorities"]["sees"] == ["public", "legitimate_interest", "authorities"]


def test_parallel_requests(client):
    """The server answers on several threads; a shared sqlite3 connection used to mix up their queries."""
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(8) as pool:
        reads = list(pool.map(lambda _: client.get(f"/passports/{SERIAL}", headers=RECYCLER).status_code, range(40)))
        writes = list(pool.map(lambda i: client.patch(f"/passports/{SERIAL}/fields/batteryWeight", headers=MAKER,
                                                      json={"value": 400 + i}).status_code, range(10)))
    assert set(reads) == {200} and set(writes) == {200}
    versions = [h["version"] for h in client.get(f"/passports/{SERIAL}/history", headers=AUTHORITY).json()]
    assert sorted(versions) == list(range(2, 12))                       # every edit got its own version


def test_extract_is_stateless(client):
    before = client.get("/passports").json()
    with open(ROOT / "docs" / "pack-datasheet-v3.pdf", "rb") as f:
        r = client.post("/extract", files={"file": ("pack-datasheet-v3.pdf", f, "application/pdf")}, params={"method": "rules"})
    assert r.status_code == 200
    body = r.json()
    assert body["method"] == "rules" and body["type"] == "datasheet"
    assert body["fields"]["ratedCapacity"]["value"] == 210.0
    assert body["fields"]["ratedCapacity"]["page"] == 2
    assert client.get("/passports").json() == before
    r = client.post("/extract", files={"file": ("notes.txt", b"hello", "text/plain")})
    assert r.status_code == 415


def web_doc(status="published", updated="2026-12-10T10:00:00.000Z"):
    return {"passport": {"id": "bp-test", "name": "Test pack", "scope": {"category": "LMT"}, "status": status,
                         "values": {"modelIdentifier": "T-1", "detailedComposition": "NMC", "operatorId": "DE1",
                                    "notInMap": "x"},
                         "sources": {"modelIdentifier": "Datasheet p.1", "operatorId": "Form"},
                         "createdAt": updated, "updatedAt": updated},
            "visibility": {"modelIdentifier": "public", "detailedComposition": "legitimate", "operatorId": "authority"}}


def test_web_passport_roles(client):
    OWNER = {"X-API-Key": "demo-owner"}
    assert client.put("/web/passports/bp-test", json=web_doc()).status_code == 403          # public may not edit
    assert client.put("/web/passports/other", json=web_doc(), headers=OWNER).status_code == 422
    assert client.put("/web/passports/bp-test", json=web_doc(), headers=OWNER).status_code == 200

    pub = client.get("/web/passports/bp-test").json()
    assert pub["values"] == {"modelIdentifier": "T-1"}
    assert pub["sources"] == {"modelIdentifier": "Datasheet p.1"}
    assert pub["withheld"] == ["detailedComposition", "notInMap", "operatorId"]
    rec = client.get("/web/passports/bp-test", headers=RECYCLER).json()["values"]
    assert set(rec) == {"modelIdentifier", "detailedComposition"}
    auth = client.get("/web/passports/bp-test", headers=AUTHORITY).json()["values"]
    assert set(auth) == {"modelIdentifier", "detailedComposition", "operatorId"}       # keys without visibility stay hidden

    # an older write loses; drafts are hidden from everyone but the owner
    old = web_doc(updated="2026-12-01T00:00:00.000Z")
    assert client.put("/web/passports/bp-test", json=old, headers=OWNER).status_code == 409
    draft = web_doc(status="draft", updated="2026-12-11T00:00:00.000Z")
    assert client.put("/web/passports/bp-test", json=draft, headers=OWNER).status_code == 200
    assert client.get("/web/passports/bp-test").status_code == 404
    assert client.get("/web/passports").json() == []
    assert [p["id"] for p in client.get("/web/passports", headers=OWNER).json()] == ["bp-test"]

    assert client.delete("/web/passports", headers=RECYCLER).status_code == 403
    assert client.delete("/web/passports", headers=OWNER).status_code == 200
    assert client.get("/web/passports", headers=OWNER).json() == []
