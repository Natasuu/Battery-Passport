"""Step 7 - Publish and test.

Builds the passport from the extracted fields under Longlist v3.0 technical names:
* out/passport.json         full passport with value, unit, access level, status and source
* out/passport_public.json  only fields whose access right is "public"
* out/passport.aasx         Asset Administration Shell package (Eclipse BaSyx SDK)
* out/passport_qr.png       QR code for the passport link (example.com placeholder)
* out/readiness-report.html one-page readiness report
Next, outside this script: upload passport.json to the BatteryPass-Ready test environment.
"""
import datetime as dt
import html
import json
import uuid

import qrcode
from basyx.aas import model
from basyx.aas.adapter import aasx

from .common import OUT, load, save

PREFERRED_NAME = {51: "ratedCapacity", 54: "certifiedUsableBatteryEnergy", 61: "originalPowerCapability",
                  70: "internalPackResistance"}


def tech_name(rule):
    names = rule["technical_names"]
    return PREFERRED_NAME.get(rule["id"]) or (names[0] if names else f"attribute{rule['id']}")


def build_passport():
    rules = {r["id"]: r for r in load("rules.json")}
    ext = load("extraction.json")["fields"]
    subs = load("substances.json")
    serial = ext.get("6", {}).get("value", "unknown")
    passport_id = f"urn:uuid:{uuid.uuid5(uuid.NAMESPACE_URL, 'demo-dpp/' + serial)}"
    header = {
        "dppSchemaVersion": "BatteryPass-Ready Data Attribute Longlist v3.0 (simplified PoC structure)",
        "dppStatus": "draft",
        "granularity": "item",
        "lastUpdate": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "digitalProductPassportId": passport_id,
        "uniqueProductIdentifier": serial,
        "batteryStatus": "original",
    }
    body = {}
    for key, f in ext.items():
        r = rules[int(key)]
        body[tech_name(r)] = {"value": f["value"], "unit": f["unit"], "access": r["access"],
                              "status": f["status"], "source": f["source"], "confidence": f["confidence"]}
    if subs["critical_raw_materials"]:
        body["criticalRawMaterials"] = {"value": subs["critical_raw_materials"], "unit": "", "access": "public",
                                        "status": "needs_review", "source": {"file": "step5 substance check"},
                                        "confidence": 0.8}
    return {"header": header, "fields": body}


def write_aasx(passport, path):
    serial = passport["header"]["uniqueProductIdentifier"]
    elements = []
    for name, f in passport["fields"].items():
        value = f["value"]
        if isinstance(value, bool):
            vt, v = bool, value
        elif isinstance(value, (int, float)):
            vt, v = float, float(value)
        else:
            vt, v = str, value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
        elements.append(model.Property(id_short=name, value_type=vt, value=v))
    sm = model.Submodel(id_=f"urn:demo:sm:batterypassport:{serial}", id_short="BatteryPassport",
                        submodel_element=elements)
    shell = model.AssetAdministrationShell(
        id_=f"urn:demo:aas:{serial}", id_short="BatteryPack",
        asset_information=model.AssetInformation(asset_kind=model.AssetKind.INSTANCE,
                                                 global_asset_id=passport["header"]["digitalProductPassportId"]),
        submodel={model.ModelReference.from_referable(sm)})
    store = model.DictObjectStore([shell, sm])
    with aasx.AASXWriter(str(path)) as writer:
        writer.write_aas(aas_ids=[shell.id], object_store=store,
                         file_store=aasx.DictSupplementaryFileContainer(), write_json=True)


def write_report(passport):
    ready = load("readiness.json")
    ext = load("extraction.json")
    s = ready["summary"]
    label = {"extracted": "Extracted", "system": "Set by system", "needs_review": "Needs review",
             "live_data": "Live BMS data", "missing": "Missing", "estimate_only": "Estimate only",
             "check_condition": "Check condition", "not_applicable": "Not applicable"}
    color = {"extracted": "#0d6e8c", "system": "#9db4bd", "needs_review": "#ffc2d6", "live_data": "#ffffff",
             "missing": "#ff2e7e", "estimate_only": "#86c9dc", "check_condition": "#ffd166"}
    e = lambda x: html.escape(str(x))
    rows = "".join(
        f"<tr><td>{x['id']}</td><td>{e(x['attribute'])}</td><td>{e(x['level'])}</td>"
        f"<td><span class=dot style='background:{color.get(x['status'], '#eee')}'></span>{label[x['status']]}</td>"
        f"<td>{e(x['owner'] or '')}</td></tr>"
        for x in ready["fields"] if x["required"] and x["in_scope"])
    checks = "".join(f"<li>{'Passed' if c['passed'] else 'FAILED'}: {e(c['check'])} ({e(c['detail'])})</li>"
                     for c in ext["plausibility"])
    acc = ext["accuracy"]
    doc = f"""<!DOCTYPE html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width">
<title>Battery passport readiness report</title><style>td:nth-child(4){{white-space:nowrap}}
body{{font:15px/1.5 system-ui,sans-serif;margin:0;padding:24px;max-width:1000px;color:#06222e}}
h1{{font-size:30px;margin:0 0 6px}}table{{border-collapse:collapse;width:100%;font-size:14px}}
td,th{{border-bottom:1px solid #cfe3ea;padding:6px 8px;text-align:left}}.k{{display:flex;flex-wrap:wrap;gap:12px;margin:16px 0}}
.k div{{border:1px solid #cfe3ea;padding:10px 14px;min-width:130px}}.k b{{display:block;font-size:26px}}
.dot{{display:inline-block;width:11px;height:11px;border-radius:3px;border:1px solid #06222e;margin-right:6px}}
.note{{color:#3d5a66;font-size:13px}}</style></head><body>
<h1>Battery passport readiness: {e(passport['header']['uniqueProductIdentifier'])}</h1>
<p class=note>Fictional demo battery. Category {e(s['category'])}, scope {e(s['scope'])}, rules from BatteryPass-Ready
Longlist v3.0. Extraction method: {e(ext['method'])}. Generated {e(passport['header']['lastUpdate'])}.</p>
<div class=k><div><b>{s['required_fields']}</b>required fields</div><div><b>{s['filled_automatically_percent']}%</b>filled automatically</div>
<div><b>{s['needs_review']}</b>need expert review</div><div><b>{s['live_data']}</b>need live BMS data</div>
<div><b>{s['missing']}</b>missing</div><div><b>{acc['accuracy_percent']}%</b>accuracy vs reference ({acc['correct']}/{acc['fields_in_reference']})</div></div>
<h2>Plausibility checks</h2><ul>{checks}</ul>
<h2>Required fields</h2><table><thead><tr><th>#</th><th>Attribute</th><th>Level</th><th>Status</th><th>Owner of gap</th></tr></thead>
<tbody>{rows}</tbody></table></body></html>"""
    (OUT / "readiness-report.html").write_text(doc)


def run():
    passport = build_passport()
    save("passport.json", passport)
    public = {"header": passport["header"],
              "fields": {k: {"value": v["value"], "unit": v["unit"]}
                         for k, v in passport["fields"].items() if v["access"] == "public"}}
    save("passport_public.json", public)
    write_aasx(passport, OUT / "passport.aasx")
    qrcode.make(f"https://example.com/dpp/{passport['header']['digitalProductPassportId']}").save(OUT / "passport_qr.png")
    write_report(passport)
    print(f"[7] passport.json ({len(passport['fields'])} fields), passport_public.json "
          f"({len(public['fields'])} public fields), passport.aasx, passport_qr.png, readiness-report.html")
    print("    next: upload passport.json to the BatteryPass-Ready test environment (batterypass-ready.gefeg.com)")
    return passport
