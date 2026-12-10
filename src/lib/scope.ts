import type { Category, Scope } from "./fields";

export const DEADLINE = new Date(2027, 1, 18); // 18 Feb 2027

export function daysUntilDeadline(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((DEADLINE.getTime() - d.getTime()) / 86_400_000));
}

export const CATEGORY_INFO: Record<Category, { label: string; examples: string; short: string }> = {
  EV: { label: "Electric vehicle battery", short: "EV", examples: "Cars, vans, trucks, buses" },
  LMT: { label: "Light means of transport", short: "LMT", examples: "E-bikes, e-scooters, e-mopeds" },
  Industrial: { label: "Industrial battery", short: "Industrial", examples: "Home and grid storage, forklifts, robots" },
  Portable: { label: "Portable battery", short: "Portable", examples: "Power tools, power stations, devices" },
  SLI: { label: "Starter battery (SLI)", short: "SLI", examples: "Starting, lighting, ignition in cars" },
};

export const EMPTY_SCOPE: Scope = {
  category: null,
  energyKwh: null,
  massKg: null,
  sealed: null,
  rechargeable: true,
  stationary: false,
  hasBms: true,
};

export type ScopeResult = {
  needsPassport: boolean;
  /** Category the regulation actually applies (an LMT battery over 25 kg counts as industrial). */
  effectiveCategory: Category | null;
  reason: string;
  approxFields?: string;
};

/**
 * Art. 77(1): passports for EV batteries, LMT batteries and industrial batteries above 2 kWh.
 * LMT = sealed and 25 kg or less. Anything heavier, not EV/LMT/SLI, counts as industrial.
 */
export function evaluateScope(s: Scope): ScopeResult {
  switch (s.category) {
    case "EV":
      return { needsPassport: true, effectiveCategory: "EV", reason: "Every EV battery placed on the EU market needs a passport.", approxFields: "about 55" };
    case "LMT": {
      const isLmt = s.sealed !== false && (s.massKg ?? 0) <= 25;
      if (isLmt) return { needsPassport: true, effectiveCategory: "LMT", reason: "Sealed LMT batteries of 25 kg or less need a passport.", approxFields: "about 55" };
      return industrial(s, "Over 25 kg or not sealed, so it counts as an industrial battery.");
    }
    case "Industrial":
      return industrial(s);
    case "Portable":
      return { needsPassport: false, effectiveCategory: "Portable", reason: "Portable batteries don't need a passport. Labelling and QR rules still apply." };
    case "SLI":
      return { needsPassport: false, effectiveCategory: "SLI", reason: "Starter (SLI) batteries are outside the passport rules." };
    default:
      return { needsPassport: false, effectiveCategory: null, reason: "" };
  }
}

function industrial(s: Scope, prefix = ""): ScopeResult {
  const kwh = s.energyKwh ?? 0;
  if (kwh > 2)
    return {
      needsPassport: true,
      effectiveCategory: "Industrial",
      reason: `${prefix ? prefix + " " : ""}Industrial batteries above 2 kWh need a passport.`.trim(),
      approxFields: "about 40",
    };
  return {
    needsPassport: false,
    effectiveCategory: "Industrial",
    reason: `${prefix ? prefix + " " : ""}Industrial batteries of 2 kWh or less don't need a passport.`.trim(),
  };
}
