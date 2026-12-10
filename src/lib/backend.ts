"use client";

// Mobile app ↔ the teammate's passport API (api/main.py), reached through the /api rewrite.
// Pipeline passports (/passports/{serial}) are filtered by role on the server, so a public
// viewer never receives restricted values. Every call falls back quietly when the API is off.

import { useEffect, useState } from "react";
import type { Category } from "./fields";
import { STEP_OF_FIELD, type Value } from "./fields";
import { toForm, type ApiField } from "./api";
import type { Passport } from "./store";
import type { Role } from "./mobile";

/** Demo keys stand in for sign-in. Firefighter and owner see the public level. */
const ROLE_KEY: Record<Role, string | null> = { fire: null, owner: null, recycle: "demo-recycler", repair: "demo-recycler" };

type RawField = {
  value: unknown;
  unit: string;
  access: string;
  status: string;
  source?: { file?: string; page?: number | null; doc_date?: string };
};
type RawPassport = { role: string; header: { uniqueProductIdentifier: string; categoryCode?: string; dppStatus?: string; lastUpdate?: string }; fields: Record<string, RawField> };

export type Live = {
  soce?: number;
  remainingAh?: number;
  cycles?: number;
  socHist?: Record<string, number>;
  tempHist?: Record<string, number>;
  events: { at: string; event: string }[];
};

export type BackendPassport = { passport: Passport; live: Live | null; role: string };

/** The API uses finer codes (SBESS, INDUSTRIAL_NO_BMS, …) and battery_type; the app uses five categories. */
export function toCategory(code: string | null | undefined, type?: string): Category {
  if (code === "EV" || code === "LMT") return code;
  const t = (type ?? code ?? "").toLowerCase();
  if (t === "portable") return "Portable";
  if (t === "sli") return "SLI";
  return "Industrial";
}

const MANUFACTURER_FROM_ADDRESS = (s: string) => s.split(",")[0].replace(/\s*\(fictional company\)/i, "").trim();

/** Map the API's role-filtered passport onto the mobile Passport shape (form keys, sources). */
export function mapPassport(raw: RawPassport): BackendPassport {
  const values: Record<string, Value> = {};
  const sources: Record<string, string> = {};
  let live: Live | null = null;
  for (const [name, f] of Object.entries(raw.fields)) {
    if (f.status === "live") {
      live ??= { events: [] };
      if (name === "stateOfCertifiedEnergy") live.soce = Number(f.value);
      if (name === "remainingCapacity") live.remainingAh = Number(f.value);
      if (name === "numberOfChargingCycles") live.cycles = Number(f.value);
      if (name === "stateOfChargeHistogram") live.socHist = f.value as Record<string, number>;
      if (name === "environmentalConditionHistogramSet") live.tempHist = f.value as Record<string, number>;
      if (name === "negativeEvents") live.events = ((f.value as { recorded_at: string; event: string }[]) ?? []).map((e) => ({ at: e.recorded_at, event: e.event }));
      continue;
    }
    const api: ApiField = { value: f.value, unit: f.unit, status: f.status, file: f.source?.file ?? "", page: f.source?.page ?? null };
    for (const [key, v] of Object.entries(toForm(name, api))) {
      if (v === undefined || !(key in STEP_OF_FIELD) || key in values) continue;
      values[key] = v;
      if (api.file) sources[key] = `${api.file}${api.page ? ` p.${api.page}` : ""}`;
    }
    if (name === "manufacturerPostalAddress" && !values.manufacturerName) values.manufacturerName = MANUFACTURER_FROM_ADDRESS(String(f.value));
    if (name === "takeBackCollectionPoints" && !values.endOfLifeInfo) values.endOfLifeInfo = String(f.value);
  }
  const h = raw.header;
  const category = toCategory(h.categoryCode);
  const passport: Passport = {
    id: h.uniqueProductIdentifier,
    name: [values.modelIdentifier, CATEGORY_NAME[category]].filter(Boolean).join(" · "),
    scope: { category, energyKwh: num(raw.fields.certifiedUsableBatteryEnergy?.value), massKg: num(raw.fields.batteryWeight?.value), sealed: true, rechargeable: true, stationary: false, hasBms: true },
    values,
    sources,
    status: h.dppStatus === "published" ? "published" : "draft",
    createdAt: h.lastUpdate ?? new Date(0).toISOString(),
    updatedAt: h.lastUpdate ?? new Date(0).toISOString(),
  };
  return { passport, live, role: raw.role };
}

const CATEGORY_NAME: Record<string, string> = { EV: "EV pack", LMT: "LMT battery", Industrial: "Industrial battery" };
const num = (v: unknown) => (typeof v === "number" ? v : null);

export async function fetchBackendPassport(serial: string, role: Role): Promise<BackendPassport | null> {
  const key = ROLE_KEY[role];
  const res = await fetch(`/api/passports/${encodeURIComponent(serial)}`, { headers: key ? { "X-API-Key": key } : {}, cache: "no-store" });
  if (!res.ok) return null;
  return mapPassport((await res.json()) as RawPassport);
}

/** Load a passport from the API for the given role. `undefined` while loading, `null` when not there. */
export function useBackendPassport(serial: string | undefined, role: Role): BackendPassport | null | undefined {
  const [state, setState] = useState<{ k: string; v: BackendPassport | null } | null>(null);
  const k = `${serial}|${ROLE_KEY[role]}`;
  useEffect(() => {
    if (!serial) return;
    let on = true;
    fetchBackendPassport(serial, role)
      .catch(() => null)
      .then((v) => on && setState({ k, v }));
    return () => {
      on = false;
    };
  }, [serial, role, k]);
  if (!serial) return null;
  if (state?.k === k) return state.v;
  // Switching role: keep showing the last answer for this battery until the new one arrives.
  return state && state.k.startsWith(`${serial}|`) ? state.v : undefined;
}

// ---------- catalogue (buyer view) ----------

export type CatalogueRow = {
  id: string;
  name: string;
  category: Category;
  chemistry: string;
  energyKwh: number;
  massKg: number;
  voltage: string;
  usedIn: string;
  needsPassport: boolean;
  serial: string;
  readyPct: number;
  readyInclReviewPct: number;
  missing: number;
  status: string;
};

type RawRow = {
  id: string; name: string; category: string | null; battery_type: string; chemistry: string; energy_kwh: number; mass_kg: number; nominal_voltage: string;
  used_in: string; passport_needed: boolean; serial: string; ready_percent: number; ready_incl_review_percent: number; missing_fields: number; dpp_status: string;
};

export async function fetchCatalogue(): Promise<CatalogueRow[]> {
  const res = await fetch("/api/catalogue", { cache: "no-store" });
  if (!res.ok) throw new Error(`Catalogue: ${res.status}`);
  return ((await res.json()) as RawRow[]).map((r) => ({
    id: r.id,
    name: r.name,
    category: toCategory(r.category, r.battery_type),
    chemistry: r.chemistry,
    energyKwh: r.energy_kwh,
    massKg: r.mass_kg,
    voltage: r.nominal_voltage,
    usedIn: r.used_in,
    needsPassport: r.passport_needed,
    serial: r.serial,
    readyPct: Math.round(r.ready_percent),
    readyInclReviewPct: Math.round(r.ready_incl_review_percent),
    missing: r.missing_fields,
    status: r.dpp_status,
  }));
}

/** Catalogue rows from the API, or null when it is not reachable (then the app shows sample data). */
export function useCatalogue(): CatalogueRow[] | null {
  const [rows, setRows] = useState<CatalogueRow[] | null>(null);
  useEffect(() => {
    fetchCatalogue().then(setRows, () => setRows(null));
  }, []);
  return rows;
}
