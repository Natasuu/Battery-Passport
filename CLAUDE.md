@AGENTS.md

# Battery Passport · project context

Hackathon prototype (Cloud Community hackathon, Munich). A web app that helps EU companies get batteries "passport-ready" for the EU Batteries Regulation (EU) 2023/1542, and helps buyers find batteries that already have a passport.

Mapping board (jobs to be done, battery table, form fields, access rules, flows, MVP priorities):
https://www.figma.com/board/Y5MCkzjwHHDItSb79nr1Iw

## The problem, from the EU industry side

- From **18 February 2027**, every EV battery, LMT battery (light means of transport: e-bikes, e-scooters, e-mopeds; sealed, 25 kg or less) and industrial battery **above 2 kWh** placed on the EU market needs a digital battery passport (Art. 77). Portable and starter (SLI) batteries don't.
- The passport belongs to the **economic operator that places the battery on the EU market**. For batteries made outside the EU that is the **EU importer**, not the factory. The importer can authorise the supplier in writing to fill it in, but stays responsible.
- Most batteries sold in Europe come from Asian makers, so the core job is the EU importer's: get complete, trustworthy passport data from a supplier before the deadline.

## Personas

- **Issuer** (in the UI: "seller"): the EU importer or OEM that places batteries on the market, plus the supplier it authorises. Main persona for the MVP.
- **Buyer**: an EU business sourcing batteries (OEM, installer, distributor, fleet). Only sees **public** data before buying.
- **Circular partner**: repairer, remanufacturer, second-life operator, recycler. Sees restricted data for a stated purpose.
- Authorities (market surveillance, notified bodies, Commission) are a view, not a user.

## Access rules (Art. 77(2) + Annex XIII)

- **Public** (Annex XIII point 1): identity, category, model, place/date, mass, capacity, chemistry, hazardous substances, extinguishing agent, critical raw materials, voltages, power, efficiency, labels, declaration of conformity, end-of-life info.
- **Legitimate interest + authorities** (point 2 and 4): detailed cathode/anode/electrolyte composition, part numbers, dismantling, safety measures; and dynamic data for one battery (status, state of health, cycles).
- **Authorities only** (point 3): test reports proving compliance.
- The implementing act that names exactly who has "legitimate interest" was due Aug 2026 and was late. Keep roles configurable, not hard-coded.
- Only the responsible operator (and whoever it authorises) can edit. Everyone else reads at their level.

## MVP scope (3–4 hours)

Must: scope check ("Do I need a passport?") → create passport → upload datasheet with AI prefill (mocked) → completeness check with a gap list → publish → passport page with public/restricted views and a QR code → buyer catalogue preview.

Should, if time: invite supplier, request missing data, compare batteries, "will you import this?" helper.

Later (show as affordances only): watchlist, data-request inbox, bulk CSV upload, batch/item granularity, EU registry, live BMS data, carbon footprint, due diligence.

**Affordance rule:** keep the build minimal but show intent. Planned features get a visible button or row marked with the `<Soon />` tag, never a dead link. Don't add more than a few per screen.

## What exists in the code

- `src/app/(app)/` pages inside the app shell (sidebar + top bar): `/` home, `/check` scope check, `/passports` catalogue, `/passports/new` create (scope check in create mode), `/find` buyer preview.
- `src/app/(focus)/` full-screen pages: `/passports/[id]/edit` editor wizard, `/passport/[id]` public passport (what the QR opens), with a "View as" switcher (Public / Recycler / Authority / Owner).
- `src/lib/fields.ts`: the passport form definition (steps, fields, BatteryPass-Ready technical keys, visibility, requirement level, conditional rules) and `readiness()`.
- `src/lib/scope.ts`: Art. 77 scope logic and the deadline.
- `src/lib/samples.ts`: 15 fictional sample batteries and the mock AI prefill for an e-bike datasheet (leaves realistic gaps).
- `src/lib/store.ts`: passports in `localStorage` through `useSyncExternalStore`, with two seeded demo passports. "Reset demo data" in the sidebar restores them. No backend yet.
- `src/components/`: `AppShell`, `ScopeCheck`, `Editor`, `PassportView`, `PassportTable`, `ui.tsx` (Button, Card, Badge, Soon, AiTag, VisibilityTag, Ring, Progress).

Demo path: Home → Create a passport → LMT, 2.7 kg, sealed → name it → Use sample datasheet → review → fill the 8 gaps → Publish → passport page → switch "View as".

## Design system

**Nata's direction is the one to follow.** `design/design-sheet.html` ("Charge Battery", green accent, dark mode) is an earlier exploration from a teammate and is not the direction for the app. Don't copy its colours, name or dark mode.

- Feel: clean and sleek, like Attio and Stripe. Light UI, thin borders, small type (13–14 px), dense tables, dark primary buttons.
- Fonts: **Inclusive Sans** for body, **Geologica** for headings (self-hosted via `@fontsource`, imported in `globals.css`; don't switch to `next/font/google`).
- Colour: **Amethyst Smoke** palette as Tailwind tokens `am-50` … `am-950` in `globals.css` (`#fafafa, #f5f3f6, #e6e2e9, #d6d2da, #9a8ea4, #766c7f, #574d60, #433b4a, #29252c, #1a161d, #0a080c`). Status colours: `ok`, `warn`, `bad` (+ `-soft`).
- Icons: `lucide-react`, `strokeWidth={1.75}`. QR: `qrcode.react`.

## Tech notes

- Next.js 16 with `cacheComponents` and Tailwind CSS 4. Read `node_modules/next/dist/docs/` before using APIs you're unsure of (see AGENTS.md).
- Client hooks that read the URL (`usePathname`, `useSearchParams`) must sit inside `<Suspense>`, or prerendering fails. Dynamic routes await `params` inside a component wrapped in `<Suspense>` (see the `(focus)` pages).
- Browser-only values (time, `window`) go through `useClientValue` in `src/lib/useClient.ts`, not `setState` in an effect (the lint rule blocks it).
- Check with `npm run lint` and `npm run build` before committing.

## Ground rules from the product owner (Nata)

- Nothing is pushed, deployed or shared without her review. Work on a branch and ask before pushing.
- Copy is plain and short. No legal advice claims: the app says "Not legal advice" where it interprets the regulation.
- Sample data is fictional. Don't use real company names for suppliers.
