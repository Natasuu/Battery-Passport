# 2-minute demo: images, script and pipeline

Open **`/demo`** on the phone (it redirects to `/m/demo`). It's the presenter script: seven scenes, each one tap.
It checks that Claude, the passport API and the label photo are there, and shows a QR you can scan.
While the demo runs, a small **Script** button on every screen takes you back to it.

Start everything with `npm run dev:phone` and open the address it prints (`https://<laptop-ip>:3000/demo`).

---

## 1. Images to generate

All batteries and companies are fictional. Don't put real brand names or logos in the prompts.
Image generators often get small text wrong. Check every number on the label before using it.

### A. `public/demo/battery-label.jpg` (the app loads this one; Claude reads it)

The "Snap the documents" scene uploads this photo with the three sample PDFs. Claude reads the label like a real one,
so the text has to be legible. The values match datasheet v3 of the demo pack.

> Close-up smartphone photo of a printed product label stuck on the grey metal housing of a large electric-car battery pack,
> in a workshop, slight angle, soft daylight, realistic, sharp and fully legible text. The white label reads exactly:
> "Example Battery Works GmbH" (top, bold) · "Lithium-ion battery pack" · "Model: EBW-P77" · "Serial: EBW-P77-26110042" ·
> "Chemistry: NMC811 / graphite" · "Nominal voltage: 370 V" · "Rated capacity: 210 Ah" · "Energy: 77.7 kWh" ·
> "Mass: 412 kg" · "Made in Augsburg, Germany · 11/2026" · "Operating temperature: -20 °C to 45 °C".
> Bottom row: a crossed-out wheeled bin symbol, a CE mark, a high-voltage warning triangle, and a blank square where a QR code would go.
> No other text, no brand logos.

Save as JPEG, about 1600 px wide, to `public/demo/battery-label.jpg`. No restart needed.

### B. Slides and backdrop (optional, not loaded by the app)

Save them anywhere, for example `public/demo/slides/`.

1. **Problem**: "Flat-lay photo of a messy desk: printed battery datasheets in two versions with different numbers circled in red, a safety data sheet, sticky notes with question marks, an open laptop with an unanswered email thread. Muted, realistic, top-down, soft light. No readable brand names."
2. **Deadline**: "Minimal dark graphic: a wall calendar page showing 18 February 2027 with a small battery icon, deep charcoal background (#0b0d10), one mint-green accent (#34e39a). Clean, lots of empty space, no other text."
3. **Hero, the passport on a battery**: "Electric-car battery pack on a workshop trolley, a hand holds a smartphone scanning a QR sticker on the pack, the phone screen glows mint green. Dark, cinematic, shallow depth of field, Tesla-style product photography."
4. **Firefighter**: "Firefighter in full gear at night beside a smoking electric car, looking at a smartphone showing a big orange card. Orange and blue light, rain, realistic, the phone screen is the brightest spot."
5. **Recycler**: "Technician in insulated gloves dismantling a lithium-ion battery module on an anti-static bench in a recycling plant, a tablet beside them shows a green health chart. Clean industrial light, realistic."
6. **E-bike**: "Commuter e-bike leaning on a wall in a European old town, the removable battery has a small QR sticker, morning light, realistic street photography, no logos."
7. **Buyer**: "Procurement manager in a battery warehouse comparing pallets on a tablet, rows of shrink-wrapped battery packs, a green 'ready' badge on the tablet. Bright, realistic."

Keep the look consistent: dark charcoal, mint green (#34e39a) for "ready", Claude coral (#d97757) for AI, orange (#ff5a1f) only for fire.

---

## 2. The 2-minute script

| Time | Scene (tap on `/demo`) | What happens (real Claude) | Say |
|---|---|---|---|
| 0:00 | Need a passport? | Three taps, scope result, days to the deadline | "From Feb 2027 every EV, e-bike and big industrial battery needs a digital passport." |
| 0:10 | Snap the documents | Label photo and 3 PDFs upload by themselves. Haiku reads each one, the battery fills cell by cell, and the **Detective** shows that datasheet v2 and v3 disagree on capacity (newest wins, you can switch). Name it → Create | "This takes a compliance person days. Claude does it in seconds and shows where every value came from." |
| 0:40 | Chase the gaps | E-bike draft: gaps grouped by Supplier / Test lab / Compliance. Tap a gap → **Mentor** explains it. Test lab → Draft email → **Use example reply** → Check: Claude finds the resistance value and says cycle life is still missing, with a follow-up ready | "You don't need to know the regulation. And no more chasing suppliers by hand." |
| 1:05 | Publish + QR | AI drafts tab → approve → Publish → QR | "One QR on the battery." |
| 1:15 | Firefighter asks | Public passport opens as firefighter and asks "It's burning, what do I use?" by itself. Big orange answer | "Same QR, different person. A firefighter gets one answer, in plain words." |
| 1:35 | Recycler asks | Recycler view: restricted data (composition, dismantling) and **live BMS data** (health, cycles, alerts) from the API, and a dismantling answer | "Everyone sees only what the law allows. Filtered on the server, not in the browser." |
| 1:55 | Find | Catalogue with real readiness from the API | "Buyers see who is passport-ready before they order." |

Before you go on stage: open `/demo` once, tap **Reset data**, and check the three chips are green.
If the Wi-Fi drops, the app still runs with demo answers and sample data.

---

## 3. The pipeline, end to end

```
 Phone (/m, Next.js)                      Next.js server                         Passport API (FastAPI + SQLite)
 ───────────────────                      ──────────────                         ──────────────────────────────
 Snap / upload / demo files ──► /api/ai/extract ──► Claude Haiku (PDF or image → JSON, fixed field list)
   fileToDoc: images to 1600 px JPEG        key stays on the server (.env.local)
 mergeDocs: newest document wins,
   numeric disagreements → Detective
 Battery cells: done / AI draft / clash / missing
 Mentor  ─────────────────────────► /api/ai/mentor  ──► Claude: what, why, who, answer
 Chaser  ─────────────────────────► /api/ai/chase   ──► Claude: draft email · check reply → found / missing / follow-up
 Store (localStorage) ── mirrors every change ──► /api/web/passports ─────────► PUT /web/passports/{id} (owner key)
 Publish → QR (/m/p/{id})
 Public passport, pick a role ──────► /api/passports/{serial} ───────────────► role filter on the server (roles.json):
                                                                                public · legitimate interest · authority
   Recycler / repair: live BMS card ◄─────────────────────────────────────────── telemetry (scripts/simulate_bms.py)
 Ask the battery ─────────────────► /api/ai/ask  ──► server keeps only fields the role may see → Claude streams the answer
                                                     ("Not in the passport" when the data doesn't say)
 Find ────────────────────────────► /api/catalogue ─────────────────────────► 15 sample batteries + readiness %
```

**Behind the API** sits the teammate's 7-step pipeline (`python run.py`), which created the demo EV passport:

1. **Rules**: reads the BatteryPass-Ready longlist v3.0 (84 attributes).
2. **Documents**: lists the PDFs and finds their type, version and date.
3. **Extract**: rules or Claude (`poc/step3_llm.py`). Normalises units, newest document wins, conflicts flagged, plausibility checks.
4. **Carbon**: rough estimate from the bill of materials (placeholder factors).
5. **Substances**: critical raw materials and flags for conditional fields.
6. **Conformance**: a status and an owner for every required field (this is the "gaps by owner").
7. **Publish**: passport JSON (full and public), AAS package, QR, HTML report. The API loads it into SQLite on start.

**Where Claude is used:** reading documents (extract), Mentor, Supplier chaser (draft and check), Talking QR (ask),
and optionally pipeline step 3. All use `claude-haiku-5-5` with low effort. Without a key everything still runs with canned demo answers.

**What is real and what is fictional:** the AI calls, the role filtering, the API and the readiness numbers are real.
The companies, documents, batteries and BMS readings are fictional. Not legal advice.
