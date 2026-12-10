// Client for the passport API (api/main.py), reached through the /api rewrite in next.config.ts.
// The API reads a PDF and returns values keyed by BatteryPass-Ready technical names;
// this file maps them onto the editor's form keys (see fields.ts).

import { CHEMISTRIES, CRMS, STEPS, STEP_OF_FIELD, type Value } from "./fields";
import type { Passport } from "./store";

export type ApiField = { value: unknown; unit: string; status: string; file: string; page: number | null };
type ExtractResponse = { document: string; type: string; method: "rules" | "llm"; fields: Record<string, ApiField> };

export type Prefill = { values: Record<string, Value>; sources: Record<string, string>; method: string };

/** API names that differ from the form keys. */
const RENAME: Record<string, string> = {
  manufacturerPostalAddress: "manufacturerAddress",
  manufacturerContactDetails: "manufacturerContact",
  economicOperatorId: "operatorId",
};

const num = (v: unknown, factor = 1) => (typeof v === "number" ? String(Math.round(v * factor * 1000) / 1000) : undefined);

function chemistry(v: unknown): string | undefined {
  const s = String(v).toLowerCase();
  if (/lfp|lifepo|iron phosphate/.test(s)) return "LFP";
  if (/lead/.test(s)) return "Lead-acid";
  if (/sodium|na-ion/.test(s)) return "Sodium-ion";
  return CHEMISTRIES.find((c) => s.includes(c.toLowerCase())) ?? "Other";
}

function text(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => (typeof x === "object" && x ? Object.values(x).filter(Boolean).join(", ") : String(x))).join("; ");
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return String(o.document ?? o.name ?? JSON.stringify(o));
  }
  return String(v);
}

/** Map one API field onto zero or more form values. */
export function toForm(name: string, f: ApiField): Record<string, Value> {
  const v = f.value;
  if (v === null || v === undefined || v === "") return {};
  switch (name) {
    case "notInUseTemperatureRange": {
      const r = v as { min?: number; max?: number };
      return { idleTempMin: num(r.min), idleTempMax: num(r.max) };
    }
    case "batteryChemistry":
      return { batteryChemistry: chemistry(v) };
    case "internalPackResistance":
      return { internalPackResistance: f.unit.toLowerCase() === "ohm" ? num(v, 1000) : num(v) };
    case "manufacturingDate":
      return { manufacturingDate: String(v).slice(0, 7) };
    case "criticalRawMaterials": {
      const s = text(v).toLowerCase();
      return { criticalRawMaterials: CRMS.filter((c) => s.includes(c.toLowerCase().replace("natural ", ""))) };
    }
    case "separateCollectionSymbol":
      return { separateCollectionSymbol: Boolean(v) };
    case "chemicalSymbol": {
      const s = text(v);
      if (/\b(no|not|none)\b/i.test(s)) return { chemicalSymbol: "None" };
      return { chemicalSymbol: /\bpb\b|lead/i.test(s) ? "Pb" : /\bcd\b|cadmium/i.test(s) ? "Cd" : "None" };
    }
    default:
      return { [RENAME[name] ?? name]: typeof v === "number" ? num(v) : text(v) };
  }
}

/** Send each PDF to the API and merge what it finds. Throws if the API is not reachable. */
export async function extractDocuments(files: File[]): Promise<Prefill> {
  const out: Prefill = { values: {}, sources: {}, method: "rules" };
  for (const file of files) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/extract", { method: "POST", body });
    if (!res.ok) {
      const detail = await res.json().then((j) => j.detail as string).catch(() => res.statusText);
      throw new Error(`${file.name}: ${detail}`);
    }
    const data = (await res.json()) as ExtractResponse;
    out.method = data.method;
    for (const [name, f] of Object.entries(data.fields)) {
      for (const [key, value] of Object.entries(toForm(name, f))) {
        if (value === undefined || !(key in STEP_OF_FIELD) || key in out.values) continue;
        out.values[key] = value;
        out.sources[key] = `${f.file}${f.page ? ` p.${f.page}` : ""}${f.status === "needs_review" ? " · check" : ""}`;
      }
    }
  }
  return out;
}

// ---------- passports on the server ----------
// The browser keeps a local copy (store.ts) and mirrors every change to /web/passports.
// Demo keys stand in for real sign-in: the workspace acts as the owner, and the passport
// page's "View as" switcher picks the key of the role it shows.

export type Viewer = "public" | "legitimate" | "authority" | "owner";

const KEYS: Record<Viewer, string | null> = {
  public: null,
  legitimate: "demo-recycler",
  authority: "demo-authority",
  owner: "demo-owner",
};

const headers = (viewer: Viewer): Record<string, string> => (KEYS[viewer] ? { "X-API-Key": KEYS[viewer] as string } : {});

/** A passport as the API returns it: values the role may not see are left out and listed in withheld. */
export type ServerPassport = Passport & { withheld: string[]; role: string };

const VISIBILITY = Object.fromEntries(STEPS.flatMap((s) => s.fields.map((f) => [f.key, f.visibility])));

export async function savePassport(p: Passport): Promise<"saved" | "conflict"> {
  const res = await fetch(`/api/web/passports/${encodeURIComponent(p.id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...headers("owner") },
    body: JSON.stringify({ passport: p, visibility: VISIBILITY }),
  });
  if (res.status === 409) return "conflict";
  if (!res.ok) throw new Error(`Save failed: ${res.status}`);
  return "saved";
}

export async function loadPassports(viewer: Viewer = "owner"): Promise<ServerPassport[]> {
  const res = await fetch("/api/web/passports", { headers: headers(viewer), cache: "no-store" });
  if (!res.ok) throw new Error(`Load failed: ${res.status}`);
  return res.json();
}

/** null when there is no published passport with this ID (or a draft, for anyone but the owner). */
export async function loadPassport(id: string, viewer: Viewer): Promise<ServerPassport | null> {
  const res = await fetch(`/api/web/passports/${encodeURIComponent(id)}`, { headers: headers(viewer), cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Load failed: ${res.status}`);
  return res.json();
}

export async function clearPassports(): Promise<void> {
  await fetch("/api/web/passports", { method: "DELETE", headers: headers("owner") });
}
