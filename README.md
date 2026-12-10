# Battery-Passport
Digital battery passport prototype for the Cloud Community hackathon, Munich edition. It explores how to present battery data required by the EU Batteries Regulation.

This branch holds two parts:

- **Web app** (Next.js, in `src/`): the MVP shell for EU importers to create passports and for buyers to find passport-ready batteries.
- **Proof of concept** (Python, in `poc/`): a seven-step pipeline that checks how ready a battery's own documents are.

## Web app

```bash
npm install
npm run dev
```

Open http://localhost:3000. What's in it:

- **Home** with three entry points: check a passport, find passport-ready batteries, create a passport.
- **Do I need a passport?** A short scope check based on Article 77 of Regulation (EU) 2023/1542.
- **Create a passport**: scope check, document upload with AI prefill, a guided form, a gap list, and publish. "Use sample datasheet" is a mock; "Choose files" sends your PDFs to the passport API (below), which reads them and returns the values.
- **Passport page** with a QR code and different views for the public, recyclers and repairers, authorities and the owner.
- **Buyer preview** with 15 fictional sample batteries.

Start the passport API in a second terminal: `.venv/bin/uvicorn api.main:app --port 8000` (see [Passport API](#passport-api-sqlite)). Next forwards `/api/*` to it; set `PASSPORT_API_URL` to use another address.

- **Passports** are kept in the browser (localStorage) and every change is saved to the passport API (SQLite, `/web/passports`); on load the two are merged, newer wins. The editor header shows whether the server has the latest changes.
- **The passport page** (what the QR opens) loads from the API. The API filters values by role, so the public view never receives restricted values; "View as" switches the demo key (recycler, authority, owner). Drafts are visible only to the owner and in the editor's preview.
- **Reading documents:** "Choose files" sends PDFs to the API (`/extract`), which returns the values with file and page; nothing is stored. "Use sample datasheet" is still a mock. Without an `ANTHROPIC_API_KEY` the API uses the rule extractor, which only knows the layout of the sample PDFs in `docs/`.
- **Consistency checks:** see [below](#consistency-checks-batterypass-12k).
- **Ask about this battery:** the passport page has an assistant (Claude) that answers from the values the current "View as" role may see. It uses the same `ANTHROPIC_API_KEY` and `AI_MODEL` as the other AI routes (`/api/ai/passport`). Without a key the panel says it isn't set up.
- **To open the QR on a phone**, open the app through your computer's network address (e.g. `http://192.168.x.x:3000`), not `localhost`, on the same Wi-Fi.

Demo keys are in the client code; this is a prototype, not real sign-in. Context for contributors and AI coding agents is in [CLAUDE.md](CLAUDE.md).

## Mobile pitch app (`/m`, branch `mobile-pitch`)

A phone-first version for the pitch, at http://localhost:3000/m. It uses the "Charge Battery" design sheet (`design/design-sheet.html`) with a Claude-style layer for AI moments (coral sparkle, soft pill buttons). Nata's desktop app above is unchanged.

| Screen | What it shows | AI |
|---|---|---|
| Home | Fleet battery (one cell per required field), days to 18 Feb 2027, four actions | |
| Scan | Camera QR scanner that opens a passport; "Read label" mode takes a photo | Form filling |
| Create | Photo, PDF or 3 sample documents; Claude fills the passport and the battery charges | Form filling, Detective |
| Passport | Battery, gaps by owner, AI drafts to approve, conflicts, publish + QR | Junior mentor, Supplier chaser |
| Public passport | Firefighter / recycler / owner / repair views, "Ask the battery" chat with voice | Talking QR |
| Need one? / Find | Three-tap scope check; catalogue of 15 sample batteries | |

### AI key

The AI features call Claude (`claude-haiku-5-5` by default) from server routes in `src/app/api/ai/`. The key never reaches the browser.

```bash
cp .env.example .env.local   # then paste your key into .env.local
npm run dev                  # restart after changing .env.local
```

`.env.local` is ignored by git. Without a key the app runs in **demo mode** (canned answers, "AI demo" chip in the corner), so the pitch still works offline. Set `AI_MODEL` in `.env.local` to try another model.

### On a phone

Phones only allow the camera on HTTPS. One command starts everything (`scripts/start_demo.sh`):

```bash
npm run dev:phone
```

It starts the passport API on port 8000 (local only; the web app forwards `/api/*` to it), fills the demo EV battery `EBW-P77-26110042` with simulated BMS readings, makes a self-signed certificate for the laptop's IP in `certificates/` (git-ignored) and starts the web app over HTTPS on the network. It prints the phone URL. Open it on a phone on the same Wi-Fi and accept the certificate warning once.

With the API running, the mobile app shows real data: Find uses `/catalogue` (readiness per battery), Home shows the live EV battery, and the public passport loads `/passports/{serial}` filtered by role on the server (recycler and repair use the `demo-recycler` key and see live health data). Without the API it falls back to the sample data. The seeded "E-bike battery 500 Wh" draft shows the AI features: a capacity clash between two datasheets, gaps per owner and a test-lab reply that was not enough.

## Battery passport readiness: proof of concept

A seven-step pipeline that checks how ready a battery's own documents are for the EU battery passport
(Regulation (EU) 2023/1542, due 18 Feb 2027 for EV, LMT and industrial batteries over 2 kWh).
It uses only open data and open-source tools.

## Run it

```bash
pip install -r requirements.txt
python3 run.py                       # EV battery, fields due Feb 2027
python3 run.py --category SBESS --scope all
python3 run.py --regenerate-docs     # rebuild the fictional sample PDFs
python3 run.py --llm                 # Claude extraction instead of rules (needs credentials, below)
```

Categories: `EV`, `LMT`, `OTHER_INDUSTRIAL`, `SBESS`, `INDUSTRIAL_NO_BMS`.
Open `out/readiness-report.html` when the run finishes.

## The seven steps

| Step | File | What it does | Output |
|---|---|---|---|
| 1 Rules | `poc/step1_rules.py` | Reads the BatteryPass-Ready Data Attribute Longlist v3.0 (84 attributes) | `out/rules.json` |
| 2 Documents | `poc/step2_documents.py` | Lists the PDFs in `docs/` and identifies their type, version and date | `out/inventory.json` |
| 3 Extract | `poc/step3_extract.py`, `poc/step3_llm.py` | Finds values, normalises units, resolves conflicts (newest document wins and is flagged), checks plausibility, scores against a reference | `out/extraction.json` |
| 4 Carbon | `poc/step4_carbon.py` | Bill of materials × emission factors: a rough estimate, not a declared footprint | `out/carbon_estimate.json` |
| 5 Substances | `poc/step5_substances.py` | Critical raw materials, element flags for conditional fields, candidate-list check | `out/substances.json` |
| 6 Conformance | `poc/step6_conformance.py` | Gives every required field a status and an owner for each gap | `out/readiness.json` |
| 7 Publish | `poc/step7_publish.py` | Passport JSON (full and public), AAS package, QR code, HTML report | `out/passport*.json`, `out/passport.aasx`, `out/passport_qr.png`, `out/readiness-report.html` |

## What is real and what is demo

| Item | Status |
|---|---|
| Longlist v3.0 (`data/2026_BatteryPass-Ready_DataAttributeLongList_v3.0.xlsx`) | **Real**, from thebatterypass.eu |
| Sample documents in `docs/` | **Fictional** ("Example Battery Works GmbH"), generated by `poc/make_sample_docs.py` |
| `data/reference_passport.json` | Expected values for the fictional pack, used to score extraction |
| Rules extractor accuracy (27/27) | Measured on documents it was written for: it says nothing about real documents |
| `data/emission_factors_demo.csv` | **Placeholder** factors. Replace them with ÖKOBAUDAT or ecoinvent and follow the official carbon footprint method |
| `data/substance_lists_demo.json` | **Demo subsets**. Replace them with the official EU critical raw materials list and the ECHA candidate list |
| Passport identifiers and QR URL | Example values (`example.com`) |

This proof of concept is not a certification. To check the output against the official model,
upload it to the BatteryPass-Ready test environment (batterypass-ready.gefeg.com) by hand.

## Passport API (SQLite)

`api/` is the backend for the hackathon MVP (board: "Battery Passport MVP – JTBD, batteries, form fields").
It stores passports in SQLite (`passport.db`). On first start it loads the pipeline's passport from
`out/passport.json` and the board's 15 sample batteries (B01 is the pipeline's battery; B02–B13 get draft
passports with their basic specs; B14 and B15 need no passport).

```bash
python run.py                          # produce out/ first
uvicorn api.main:app --reload          # then open http://127.0.0.1:8000/docs
python scripts/simulate_bms.py         # second terminal: 30 simulated BMS readings for B01
python -m pytest -q                    # tests
```

Delete `passport.db` to start from a clean demo.

### Who sees what

Roles are configuration in [api/roles.json](api/roles.json), because the act naming who has legitimate interest
is still pending. Send a demo key in the `X-API-Key` header:

| Key | Role | Sees | Can |
|---|---|---|---|
| none | public | Public fields, with source document and checked yes/no | Read, request missing data |
| `demo-recycler` | legitimate interest | + dismantling, composition, live battery data | + read telemetry |
| `demo-authority` | authorities | + test reports | + read change history |
| `demo-owner` | owner (EU importer/OEM or authorised supplier) | Everything | + create, upload, edit, publish, answer requests, post BMS data |

### Endpoints

| Board item | Endpoint |
|---|---|
| Scope check (MUST) | `POST /scope-check`: battery type, kWh, mass, sealed, BMS, stationary → passport needed? category, field count |
| Add a battery model | `POST /passports/draft` (owner): runs the scope check and creates a draft |
| Datasheet upload + AI prefill (MUST) | `POST /passports/{serial}/documents` (owner, PDF; `method=llm` uses Claude and needs `ANTHROPIC_API_KEY`). Approved values are never overwritten |
| Completeness check (MUST) | `GET /passports/{serial}/readiness`: Feb 2027 fields, ready %, gap list with owners and open requests |
| Review prefilled values | `GET /passports/{serial}/review-queue`, `PATCH /passports/{serial}/fields/{name}` (owner); every change is versioned, see `GET .../history` |
| Publish (MUST) | `POST /passports/{serial}/publish` (owner): refuses while gaps remain, `force=true` for a demo |
| Passport page + QR (MUST) | `GET /p/{serial}` (HTML public view), `GET /passports/{serial}/qr` (opens that page; set `PUBLIC_BASE_URL` for a public host), `GET /passports/{serial}` (JSON, per role) |
| Catalogue (MUST) | `GET /catalogue?category=LMT&chemistry=LFP&min_kwh=&max_kwh=&passport_ready=&min_ready_percent=` |
| Compare up to 3 (SHOULD) | `GET /catalogue/compare?ids=B01,B02,B05` |
| Request missing data (MUST) | `POST /passports/{serial}/requests` (anyone) → `GET /passports/{serial}/requests` and `POST /requests/{id}/answer` (owner); the answer goes into review |
| Live battery data (LATER on the board) | `POST`/`GET /passports/{serial}/telemetry` |

Limits: the demo keys are hard-coded examples; there is one owner for all passports; the rules extractor only
knows the sample documents' layout (use `method=llm` for other PDFs); SQLite is a single local file.

## Consistency checks (BatteryPass-12K)

[api/consistency.py](api/consistency.py) looks for contradictions inside a passport with plain rules, no AI: voltages out of order, wrong number of values, unknown codes, tracing dates that conflict, more material traced than the battery contains, supplier shares that don't add up. Physics links (energy vs mass × energy density, energy vs capacity × voltage) are reported as warnings.

They are scored on [BatteryPass-12K](https://huggingface.co/datasets/RECAT-LTU/batterypass12K) (Adewumi et al. 2026, [arXiv:2604.26986](https://arxiv.org/abs/2604.26986), CC-BY-4.0): 10,800 synthetic passports in the GBA pilot format, labelled conformant or nonconformant (the test split is not published).

```bash
python scripts/import_batterypass12k.py   # downloads 25 MB to data/, loads table bp12k into passport.db
```

The passports name real companies, so the import replaces every company, model name and pilot link with fictional ones and stops if any is left. Rules were tuned on the training split only.

| Split | Passports | Macro F1 | False alarms | Missed |
|---|---|---|---|---|
| Training | 9,600 | 0.998 | 14 | 7 |
| Validation | 1,200 | 0.998 | 3 | 0 |

For comparison, the best model in the paper reached F1 0.98 on validation and 0.71 on the test set. The web app shows the results under **Consistency checks**; the API has `GET /bp12k/summary`, `GET /bp12k/passports` (filters: split, label, result, error_type, pilot) and `POST /check` for any passport in this format.

## LLM mode

`--llm` sends each document's text to Claude (`claude-opus-5-5`, overridable with `POC_MODEL`) and asks for
values with structured output. Each value must quote the page it came from; values whose quote is not found
on that page are dropped. Server-side refusal fallbacks are enabled. Set up credentials first:

```bash
ant auth login   # or set ANTHROPIC_API_KEY
```

This mode has not been tested end to end yet, because no credentials were available where it was built.

## Next steps toward real use

1. Run it on one real product's datasheet, safety data sheet and declaration of conformity, in LLM mode, and have an expert review every field.
2. Swap in real emission factors and official substance lists.
3. Map the output to the BatteryPass data model v3.0 and validate it in the test environment.
4. Connect live BMS data for the dynamic fields (state of health, cycles, temperature histograms).
