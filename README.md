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
- **Create a passport**: scope check, document upload with a mocked AI prefill, a guided form, a gap list, and publish.
- **Passport page** with a QR code and different views for the public, recyclers and repairers, authorities and the owner.
- **Buyer preview** with 15 fictional sample batteries.

Data is stored in the browser (localStorage); there is no backend yet. Context for contributors and AI coding agents is in [CLAUDE.md](CLAUDE.md).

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

Phones only allow the camera on HTTPS, so start the server with a self-signed certificate:

```bash
npm run dev:phone
```

Then open `https://<your-laptop-ip>:3000/m` on the phone (same Wi-Fi) and accept the certificate warning. Desktop browsers can use `http://localhost:3000/m`.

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
