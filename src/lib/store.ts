"use client";

import { useSyncExternalStore } from "react";
import type { Scope, Value } from "./fields";
import { clearPassports, loadPassports, savePassport } from "./api";
import { SAMPLE_PREFILL } from "./samples";

export type PassportStatus = "draft" | "published";

export type ChaseState = { status: "sent" | "answered" | "not_enough"; subject?: string; body?: string; followUp?: string };

export type Passport = {
  id: string;
  name: string;
  scope: Scope;
  values: Record<string, Value>;
  /** Where an AI-prefilled value came from, e.g. "Datasheet p.2". */
  sources: Record<string, string>;
  status: PassportStatus;
  /** Mobile app: AI-filled values a person has approved. */
  reviewed?: Record<string, boolean>;
  /** Mobile app: values from other documents that disagree with the chosen one (the Detective). */
  conflicts?: Record<string, { value: Value; source: string }[]>;
  /** Mobile app: supplier chaser state per owner group. */
  chase?: Record<string, ChaseState>;
  createdAt: string;
  updatedAt: string;
};

const KEY = "bp.passports.v1";
const listeners = new Set<() => void>();
let cache: Passport[] | null = null;

const SEED: Passport[] = [
  {
    id: "bp-home-10",
    name: "Home storage unit 10 kWh",
    scope: { category: "Industrial", energyKwh: 10, massKg: 100, sealed: true, rechargeable: true, stationary: true, hasBms: true },
    values: {
      manufacturerName: "Sunfold Storage Ltd.",
      manufacturerAddress: "12 Xinhua Road, Shenzhen, China",
      manufacturerContact: "eu@sunfold.example",
      manufacturingPlace: "Shenzhen, China",
      operatorName: "Helio Haus GmbH, Munich",
      operatorId: "DE123456789000",
      manufacturingDate: "2026-10",
      modelIdentifier: "SF-HS10",
      batchNumber: "2610-A",
      granularity: "Batch",
      batteryChemistry: "LFP",
      ratedCapacity: "200",
      nominalVoltage: "51.2",
      minimalVoltage: "44",
      maximumVoltage: "57.6",
      originalPowerCapability: "5000",
      powerLimit: "6000",
      internalPackResistance: "20",
      idleTempMin: "-10",
      idleTempMax: "40",
      expectedLifetimeYears: "15",
      expectedLifetimeCycles: "6000",
      initialRoundTripEnergyEfficiency: "95",
      cycleLifeChargeCRate: "0.5",
      criticalRawMaterials: ["Lithium", "Natural graphite"],
      hazardousSubstances: "LiPF6 electrolyte salt.",
      detailedComposition: "Cathode: LiFePO4. Anode: graphite. Electrolyte: LiPF6 in EC/EMC.",
      extinguishingAgent: "Water",
      renewableContentShare: "3",
      euDeclarationOfConformity: "SF-HS10_DoC.pdf",
      complianceTestReportResults: "SF-HS10_IEC62619_report.pdf",
      dismantlingInformation: "SF-HS10_dismantling.pdf",
      safetyMeasures: "SF-HS10_safety.pdf",
      sparePartReplacementDetails: "Modules SF-M5, BMS SF-B1. service@sunfold.example",
      separateCollectionSymbol: true,
      endOfLifeInfo: "Take-back through the installer or the Helio Haus collection scheme.",
    },
    sources: {},
    status: "published",
    createdAt: "2026-12-02T09:00:00.000Z",
    updatedAt: "2026-12-08T15:20:00.000Z",
  },
  {
    id: "bp-forklift-30",
    name: "Forklift battery, classic",
    scope: { category: "Industrial", energyKwh: 30, massKg: 1100, sealed: false, rechargeable: true, stationary: false, hasBms: false },
    values: {
      manufacturerName: "Hebel Batterien GmbH",
      manufacturerAddress: "Industriestraße 4, 33602 Bielefeld, Germany",
      operatorName: "Hebel Batterien GmbH",
      modelIdentifier: "HB-48-625",
      batteryChemistry: "Lead-acid",
      nominalVoltage: "48",
      ratedCapacity: "625",
      criticalRawMaterials: [],
      extinguishingAgent: "CO₂",
    },
    sources: {},
    status: "draft",
    createdAt: "2026-12-09T11:00:00.000Z",
    updatedAt: "2026-12-09T11:40:00.000Z",
  },  // Showcase for the mobile pitch: an AI-drafted e-bike passport with a document clash,
  // gaps for each owner (supplier, test lab, compliance) and a lab reply that was not enough.
  {
    id: "bp-ebike-500",
    name: "E-bike battery 500 Wh",
    scope: { category: "LMT", energyKwh: 0.5, massKg: 2.7, sealed: true, rechargeable: true, stationary: false, hasBms: true },
    values: Object.fromEntries(
      Object.entries({ ...SAMPLE_PREFILL.values, operatorName: "Helio Haus GmbH, Munich" }).filter(
        ([k]) => !["internalPackResistance", "expectedLifetimeCycles", "powerLimit"].includes(k)
      )
    ),
    sources: { ...SAMPLE_PREFILL.sources, ratedCapacity: "Datasheet v3 p.2 · 2026-11" },
    reviewed: { manufacturerName: true, modelIdentifier: true, batteryChemistry: true, nominalVoltage: true, operatorName: true },
    conflicts: { ratedCapacity: [{ value: "13.4", source: "Datasheet v2 p.2 · 2026-03" }] },
    chase: {
      lab: {
        status: "not_enough",
        subject: "PP-36V-500: test data for the EU battery passport",
        body: "Hello, for the EU battery passport we need the IEC 62133 test report, internal resistance, power limit and cycle life of PP-36V-500.",
        followUp: "Thanks for the report. It covers safety, but not internal resistance, power limit or cycle life. Could you send those three values?",
      },
    },
    status: "draft",
    createdAt: "2026-12-10T08:30:00.000Z",
    updatedAt: "2026-12-10T09:10:00.000Z",
  },
];

function read(): Passport[] {
  if (cache) return cache;
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as Passport[]) : SEED;
  } catch {
    cache = SEED;
  }
  return cache;
}

function write(next: Passport[], sync = true) {
  const before = cache;
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
  if (sync) for (const p of next) if (!before?.includes(p)) push(p.id);
}

function subscribe(l: () => void) {
  listeners.add(l);
  pull();
  return () => listeners.delete(l);
}

// ---------- server sync ----------
// The local copy keeps the editor instant and working offline. Every change is pushed to the
// passport API (debounced), and on first use the two are merged: the newer updatedAt wins.

export type SyncState = "idle" | "syncing" | "saved" | "offline";
let syncState: SyncState = "idle";
const syncListeners = new Set<() => void>();
function setSync(s: SyncState) {
  syncState = s;
  syncListeners.forEach((l) => l());
}

let pulled = false;
async function pull() {
  if (pulled || typeof window === "undefined") return;
  pulled = true;
  setSync("syncing");
  try {
    const remote = new Map<string, Passport>();
    for (const r of await loadPassports("owner")) {
      const p: Partial<typeof r> = { ...r };
      delete p.withheld;
      delete p.role;
      remote.set(r.id, p as Passport);
    }
    const local = read();
    const merged = local.map((p) => {
      const r = remote.get(p.id);
      return r && r.updatedAt > p.updatedAt ? r : p;
    });
    for (const r of remote.values()) if (!local.some((p) => p.id === r.id)) merged.push(r);
    merged.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    const toPush = merged.filter((p) => !remote.has(p.id) || p.updatedAt > (remote.get(p.id) as Passport).updatedAt);
    write(merged, false);
    await Promise.all(toPush.map((p) => savePassport(p)));
    setSync("saved");
  } catch {
    setSync("offline");
  }
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
function push(id: string) {
  clearTimeout(timers.get(id));
  setSync("syncing");
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id);
      const p = read().find((x) => x.id === id);
      if (!p) return;
      savePassport(p).then(
        () => setSync(timers.size ? "syncing" : "saved"),
        () => setSync("offline"),
      );
    }, 500),
  );
}

/** "saved" when the server has the latest changes, "offline" when the passport API can't be reached. */
export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (l) => {
      syncListeners.add(l);
      return () => syncListeners.delete(l);
    },
    () => syncState,
    () => "idle",
  );
}

export function usePassports(): Passport[] {
  return useSyncExternalStore(subscribe, read, () => SEED);
}

export function usePassport(id: string): Passport | undefined {
  const all = usePassports();
  return all.find((p) => p.id === id);
}

export function createPassport(name: string, scope: Scope): Passport {
  const now = new Date().toISOString();
  const p: Passport = {
    id: "bp-" + Math.random().toString(36).slice(2, 8),
    name: name.trim() || "Untitled battery",
    scope,
    values: {},
    sources: {},
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };
  write([p, ...read()]);
  return p;
}

/** Create a passport with prefilled values (mobile AI flow). */
export function createPassportWith(init: Pick<Passport, "name" | "scope"> & Partial<Passport>): Passport {
  const now = new Date().toISOString();
  const p: Passport = {
    values: {},
    sources: {},
    status: "draft",
    ...init,
    id: "bp-" + Math.random().toString(36).slice(2, 8),
    name: init.name.trim() || "Untitled battery",
    createdAt: now,
    updatedAt: now,
  };
  write([p, ...read()]);
  return p;
}

export function updatePassport(id: string, patch: Partial<Passport>) {
  write(read().map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p)));
}

export function resetDemo() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  cache = null;
  // Clear the server first, so the reseeded passports are not older than what it holds.
  clearPassports()
    .catch(() => setSync("offline"))
    .finally(() => write(SEED.map((p) => ({ ...p }))));
}
