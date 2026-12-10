import { FIELD_BY_KEY, isFilled, requiredFields, type Category, type Field, type Scope, type Value, type Visibility } from "./fields";
import type { Passport } from "./store";

/* ------------------------------------------------------------------ */
/* Charge Battery cells                                                */
/* ------------------------------------------------------------------ */

export type CellStatus = "done" | "draft" | "conflict" | "missing";
export type Cell = { key: string; label: string; status: CellStatus };

const ORDER: CellStatus[] = ["done", "draft", "conflict", "missing"];

export function cellStatus(p: Passport, key: string): CellStatus {
  if (!isFilled(p.values[key])) return "missing";
  if (p.conflicts?.[key]?.length) return "conflict";
  if (p.sources[key] && !p.reviewed?.[key]) return "draft";
  return "done";
}

export function passportCells(p: Passport): Cell[] {
  return requiredFields(p.scope, p.values)
    .map((f) => ({ key: f.key, label: f.label, status: cellStatus(p, f.key) }))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
}

export function cellSummary(cells: Cell[]) {
  const count = (s: CellStatus) => cells.filter((c) => c.status === s).length;
  const total = cells.length || 1;
  const done = count("done");
  const draft = count("draft");
  const conflict = count("conflict");
  const missing = count("missing");
  return { total: cells.length, done, draft, conflict, missing, pct: Math.round((100 * (done + draft + conflict)) / total) };
}

/* ------------------------------------------------------------------ */
/* Who owns a gap                                                      */
/* ------------------------------------------------------------------ */

export type Owner = "supplier" | "lab" | "compliance";

const LAB = new Set([
  "complianceTestReportResults",
  "internalPackResistance",
  "originalPowerCapability",
  "powerLimit",
  "expectedLifetimeYears",
  "expectedLifetimeCycles",
  "initialRoundTripEnergyEfficiency",
  "cycleLifeChargeCRate",
  "capacityExhaustionThreshold",
]);
const COMPLIANCE = new Set(["operatorName", "operatorId", "granularity", "batchNumber", "euDeclarationOfConformity", "separateCollectionSymbol", "endOfLifeInfo"]);

export function ownerOf(key: string): Owner {
  if (LAB.has(key)) return "lab";
  if (COMPLIANCE.has(key)) return "compliance";
  return "supplier";
}

export const OWNER_LABEL: Record<Owner, string> = { supplier: "Supplier", lab: "Test lab", compliance: "Compliance" };

/* ------------------------------------------------------------------ */
/* Roles for the Talking QR                                            */
/* ------------------------------------------------------------------ */

export type Role = "fire" | "recycle" | "owner" | "repair";

export const ROLE_ACCESS: Record<Role, Visibility[]> = {
  fire: ["public"],
  owner: ["public"],
  recycle: ["public", "legitimate"],
  repair: ["public", "legitimate"],
};

export const ROLE_LABEL: Record<Role, string> = { fire: "Firefighter", recycle: "Recycler", owner: "Owner", repair: "Repair" };

export const ROLE_QUESTIONS: Record<Role, string[]> = {
  fire: ["It's burning, what do I use?", "Is it toxic?", "What chemistry is it?"],
  recycle: ["How do I take it apart?", "Which materials are inside?", "Which parts are reusable?"],
  owner: ["How long will it last?", "Where do I return it?", "What's the warranty?"],
  repair: ["Which spare parts exist?", "What safety measures apply?", "What's the internal resistance?"],
};

export function visibleValues(p: Pick<Passport, "values">, role: Role) {
  const allowed = ROLE_ACCESS[role];
  return Object.entries(p.values).filter(([k, v]) => FIELD_BY_KEY[k] && allowed.includes(FIELD_BY_KEY[k].visibility) && isFilled(v));
}

/* ------------------------------------------------------------------ */
/* Values                                                              */
/* ------------------------------------------------------------------ */

export function showValue(f: Field | undefined, v: Value): string {
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (!isFilled(v)) return "—";
  return f?.unit ? `${v} ${f.unit}` : String(v);
}

/** Turn a raw string from the AI into a value of the right shape, or undefined if it doesn't fit. */
export function normaliseValue(f: Field, raw: string): Value {
  const s = raw.trim();
  if (!s) return undefined;
  switch (f.type) {
    case "number": {
      const m = s.replace(/,/g, "").match(/-?\d+(\.\d+)?/);
      return m ? m[0] : undefined;
    }
    case "boolean":
      return /^(true|yes|present|1)$/i.test(s);
    case "multiselect": {
      const parts = s.split(/[,;\n]/).map((x) => x.trim().toLowerCase());
      const hits = (f.options ?? []).filter((o) => parts.some((p) => p && (o.toLowerCase().includes(p) || p.includes(o.toLowerCase()))));
      return hits.length ? hits : undefined;
    }
    case "select": {
      const hit = (f.options ?? []).find((o) => o.toLowerCase() === s.toLowerCase()) ?? (f.options ?? []).find((o) => s.toLowerCase().includes(o.toLowerCase()));
      return hit ?? undefined;
    }
    case "month": {
      const m = s.match(/(\d{4})-(\d{2})/);
      return m ? `${m[1]}-${m[2]}` : undefined;
    }
    default:
      return s;
  }
}

/* ------------------------------------------------------------------ */
/* Extraction result (shared by live AI and demo mode)                 */
/* ------------------------------------------------------------------ */

export type ExtractItem = { key: string; value: string; source: string };
export type ExtractDoc = { name: string; docTitle: string; docDate: string; fields: ExtractItem[] };

export type Merged = {
  values: Record<string, Value>;
  sources: Record<string, string>;
  conflicts: Record<string, { value: Value; source: string }[]>;
  scope: Partial<Scope>;
};

const CATEGORIES: Category[] = ["EV", "LMT", "Industrial", "Portable", "SLI"];

/** Merge per-document results. Newest document wins; disagreements become conflicts (the Detective). */
export function mergeDocs(docs: ExtractDoc[]): Merged {
  const sorted = [...docs].sort((a, b) => (b.docDate || "").localeCompare(a.docDate || ""));
  const out: Merged = { values: {}, sources: {}, conflicts: {}, scope: {} };
  for (const d of sorted) {
    for (const item of d.fields) {
      const src = `${d.name} · ${item.source}`.slice(0, 160);
      if (item.key.startsWith("_")) {
        if (item.key === "_category") {
          const c = CATEGORIES.find((x) => item.value.toLowerCase().includes(x.toLowerCase()) || (x === "EV" && /electric vehicle/i.test(item.value)));
          if (c && !out.scope.category) out.scope.category = c;
        }
        const n = parseFloat(item.value.replace(/,/g, ""));
        if (item.key === "_energyKwh" && !isNaN(n) && out.scope.energyKwh == null) out.scope.energyKwh = n;
        if (item.key === "_massKg" && !isNaN(n) && out.scope.massKg == null) out.scope.massKg = n;
        continue;
      }
      const f = FIELD_BY_KEY[item.key];
      if (!f) continue;
      const v = normaliseValue(f, item.value);
      if (v === undefined) continue;
      if (out.values[item.key] === undefined) {
        out.values[item.key] = v;
        out.sources[item.key] = src;
      } else if (JSON.stringify(out.values[item.key]) !== JSON.stringify(v) && f.type === "number") {
        (out.conflicts[item.key] ??= []).push({ value: v, source: src });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Sample documents (fictional EBW-P77 pack from the Python PoC)       */
/* ------------------------------------------------------------------ */

export const SAMPLE_DOCS = [
  { name: "pack-datasheet-v3.pdf", url: "/samples/pack-datasheet-v3.pdf" },
  { name: "pack-datasheet-v2.pdf", url: "/samples/pack-datasheet-v2.pdf" },
  { name: "safety-data-sheet.pdf", url: "/samples/safety-data-sheet.pdf" },
];

const ds = (v: "3.0" | "2.1", cap: string, rte: string): ExtractDoc => ({
  name: v === "3.0" ? "pack-datasheet-v3.pdf" : "pack-datasheet-v2.pdf",
  docTitle: `Product datasheet EBW-P77 v${v}`,
  docDate: v === "3.0" ? "2026-10-01" : "2025-06-15",
  fields: [
    { key: "_category", value: "EV", source: "p.1 · Battery category" },
    { key: "_energyKwh", value: v === "3.0" ? "77.7" : "75.9", source: "p.2 · Certified usable energy" },
    { key: "_massKg", value: v === "3.0" ? "412" : "418", source: "p.1 · Battery mass" },
    { key: "manufacturerName", value: "Example Battery Works GmbH", source: "p.1 · Manufacturer" },
    { key: "manufacturerAddress", value: "Musterstrasse 12, 86150 Augsburg, Germany", source: "p.1 · Manufacturer" },
    { key: "manufacturerContact", value: "dpp@example.com", source: "p.1 · Contact" },
    { key: "manufacturingPlace", value: "Augsburg, Germany", source: "p.1 · Manufacturing place" },
    { key: "modelIdentifier", value: "EBW-P77", source: "p.1 · Model" },
    { key: "commercialWarrantyPeriod", value: "96", source: "p.1 · 8 years or 160,000 km" },
    { key: "batteryChemistry", value: "NMC", source: "p.1 · NMC811 / graphite" },
    { key: "ratedCapacity", value: cap, source: `p.2 · "Rated capacity ${cap} Ah"` },
    { key: "nominalVoltage", value: "370", source: "p.2 · Nominal voltage" },
    { key: "minimalVoltage", value: "300", source: "p.2 · Minimum voltage" },
    { key: "maximumVoltage", value: "420", source: "p.2 · Maximum voltage" },
    { key: "originalPowerCapability", value: "250000", source: "p.2 · 250 kW" },
    { key: "powerLimit", value: "270000", source: "p.2 · 270 kW" },
    { key: "internalPackResistance", value: "72", source: "p.2 · 72 mOhm" },
    { key: "idleTempMin", value: "-20", source: "p.2 · -20 to 45 °C" },
    { key: "idleTempMax", value: "45", source: "p.2 · -20 to 45 °C" },
    { key: "expectedLifetimeYears", value: "10", source: "p.2 · Expected lifetime" },
    { key: "expectedLifetimeCycles", value: "3000", source: "p.2 · 3000 cycles" },
    { key: "initialRoundTripEnergyEfficiency", value: rte, source: `p.2 · "${rte} %"` },
    { key: "cycleLifeChargeCRate", value: "0.33", source: "p.2 · 0.33 C" },
    { key: "capacityExhaustionThreshold", value: "70", source: "p.2 · 70 %" },
  ],
});

/** Demo-mode answer for the sample documents (what Claude returns when the key is set). */
export const MOCK_SAMPLE_DOCS: ExtractDoc[] = [
  ds("3.0", "210", "95.5"),
  ds("2.1", "205", "95.0"),
  {
    name: "safety-data-sheet.pdf",
    docTitle: "Safety data sheet EBW-P77",
    docDate: "2026-09-20",
    fields: [
      { key: "criticalRawMaterials", value: "Lithium, Cobalt, Nickel, Manganese, Natural graphite, Aluminium, Copper", source: "p.1 · Section 3" },
      {
        key: "hazardousSubstances",
        value: "Lithium hexafluorophosphate (H302, H314, H372); lithium nickel manganese cobalt oxide (H317, H350i, H372). May release hydrogen fluoride when damaged.",
        source: "p.1 · Section 2",
      },
      { key: "detailedComposition", value: "Cathode: NMC (38 %). Anode: graphite (18 %). Electrolyte: LiPF6 in ethylene and dimethyl carbonate.", source: "p.1 · Section 3" },
      { key: "extinguishingAgent", value: "Water", source: "p.1 · Section 5" },
    ],
  },
];
