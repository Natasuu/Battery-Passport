"""Consistency checks (api/consistency.py), on a passport shaped like a BatteryPass-12K pilot sample."""
import copy
import json

import pytest
from fastapi.testclient import TestClient

from api import db
from api.consistency import check, score
from api.main import create_app

BASE = {
    "pilot": {"pilot_id": "Pilot 01", "partners": ["Amberline Cells"]},
    "battery_information": {
        "battery_serial_number": "001PBXXX000002E70000", "battery_chemistry": "LFP",
        "tracing_period_start": "07 Jan 2024", "tracing_period_end": "11 Jun 2024", "manufacturing_date": "Jul 2024",
        "weight_kg": 535, "total_energy_kwh": 75.06, "energy_density_Wh_per_kg": 140.3, "rated_capacity_Ah": 204.5,
        "number_of_cells_per_battery": 114, "expected_lifetime": 1200, "voltage_V_min_nominal_max": [228, 367, 422],
        "temperature_range_C_min_max": [-30, 60], "traceability_level": {"score": "2/3"},
    },
    "bill_of_materials": {"raw_materials_share_percent": 45.05, "recycled_materials_share_percent": 0.0},
    "materials": {
        "primary_traced_material": {"material": "Lithium", "physical_amount_kg": 163.0, "traced_amount_kg": 163.0,
                                    "company_share_percent": 100.0, "other_companies_share_percent": 0.0},
        "secondary_traced_material": {"material": "Graphite", "physical_amount_kg": 78.0, "traced_amount_kg": 78.0,
                                      "company_shares": [{"share_percent": 50.0}, {"share_percent": 50.0},
                                                         {"share_percent": 0.0, "traceability": "not traced"}]},
    },
}


def with_change(path, value):
    doc = copy.deepcopy(BASE)
    *parents, last = path.split(".")
    node = doc
    for p in parents:
        node = node[p]
    node[last] = value
    return doc


def errors(doc):
    return {i["type"] for i in check(doc) if i["severity"] == "error"}


def test_base_passport_is_consistent():
    assert check(BASE) == []


@pytest.mark.parametrize("path, value, expected", [
    ("battery_information.voltage_V_min_nominal_max", [228, 367], "wrong_array_length"),
    ("battery_information.temperature_range_C_min_max", [-30], "wrong_array_length"),
    ("battery_information.voltage_V_min_nominal_max", [400, 367, 422], "unrealistic_data"),
    ("battery_information.energy_density_Wh_per_kg", -20, "unrealistic_data"),
    ("battery_information.expected_lifetime", 10, "unrealistic_data"),
    ("battery_information.battery_chemistry", "XYZ", "invalid_codes"),
    ("battery_information.battery_serial_number", "001-PB XX", "invalid_codes"),
    ("battery_information.traceability_level", {"score": "5/3"}, "invalid_codes"),
    ("battery_information.tracing_period_end", "01 Jan 2024", "conflicting_dates"),
    ("battery_information.manufacturing_date", "Dec 2023", "conflicting_dates"),
    ("materials.primary_traced_material.traced_amount_kg", 200.0, "physical_vs_traced"),
    ("materials.primary_traced_material.traced_amount_kg", 50.0, "physical_vs_traced"),
    ("materials.primary_traced_material.other_companies_share_percent", 30.0, "linked_values"),
])
def test_each_planted_error_type_is_caught(path, value, expected):
    assert expected in errors(with_change(path, value))


def test_physics_links_are_warnings_not_errors():
    issues = check(with_change("battery_information.total_energy_kwh", 90.0))
    assert issues and all(i["severity"] == "warning" and i["type"] == "linked_values" for i in issues)


def test_untraced_shares_are_not_an_error():
    doc = with_change("materials.secondary_traced_material.company_shares", [{"share_percent": 0.0}, {"share_percent": 0.0}])
    doc["materials"]["secondary_traced_material"]["traced_amount_kg"] = 0.0
    assert errors(doc) == set()


def test_score():
    rows = [{"conformant": 1, "errors": 0}, {"conformant": 1, "errors": 2}, {"conformant": 0, "errors": 1},
            {"conformant": 0, "errors": 0}]
    s = score(rows)
    assert (s["false_alarms"], s["missed"], s["accuracy"]) == (1, 1, 0.5)


@pytest.fixture
def client(tmp_path):
    app = create_app(db_path=tmp_path / "t.db", seed_from=None, seed_catalogue=False)
    conn = db.connect(tmp_path / "t.db")
    bad = with_change("battery_information.tracing_period_end", "01 Jan 2024")
    rows = []
    for i, (doc, label, split, planted) in enumerate([(BASE, 1, "validation", None),
                                                       (bad, 0, "validation", "conflicting_dates"),
                                                       (bad, 1, "training", None)]):
        issues = check(doc)
        rows.append({"id": f"S{i}", "split": split, "conformant": label, "conformant_group": None,
                     "planted_types": planted, "num_inconsistencies": int(bool(planted)), "pilot": "Pilot 01",
                     "chemistry": "LFP", "model": "MODEL-01", "producer": "Amberline Cells", "weight_kg": 535,
                     "energy_kwh": 75.06, "capacity_ah": 204.5,
                     "errors": sum(x["severity"] == "error" for x in issues),
                     "warnings": sum(x["severity"] == "warning" for x in issues),
                     "issues": json.dumps(issues), "doc": json.dumps(doc)})
    db.replace_bp12k(conn, rows)
    return TestClient(app)


def test_bp12k_api(client):
    s = client.get("/bp12k/summary").json()["splits"]
    assert s["validation"]["score"]["accuracy"] == 1.0
    assert s["validation"]["caught_per_type"] == {"conflicting_dates": {"caught": 1, "planted": 1}}
    assert s["training"]["score"]["false_alarms"] == 1
    assert client.get("/bp12k/passports?result=false_alarm").json()["total"] == 1
    page = client.get("/bp12k/passports?split=validation&error_type=conflicting_dates").json()
    assert [i["id"] for i in page["items"]] == ["S1"] and "passport" not in page["items"][0]
    one = client.get("/bp12k/passports/S1").json()
    assert one["passport"]["battery_information"]["tracing_period_end"] == "01 Jan 2024"
    assert client.get("/bp12k/passports/nope").status_code == 404
    r = client.post("/check", json=BASE).json()
    assert r == {"conformant": True, "issues": []}


def test_bp12k_summary_when_not_loaded(tmp_path):
    c = TestClient(create_app(db_path=tmp_path / "e.db", seed_from=None, seed_catalogue=False))
    assert c.get("/bp12k/summary").status_code == 404
