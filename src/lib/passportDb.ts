// Where passports are stored: the local passport API with SQLite (api/main.py, /web/passports),
// reached through the /api rewrite in next.config.ts. Demo API keys stand in for sign-in: the
// workspace acts as the owner, and the passport page's "View as" switcher picks the key of the
// role it shows. The browser keeps a local copy (store.ts) and mirrors every change here.
// The server decides which fields a role receives, not this code.

import { STEPS } from "./fields";
import type { Passport } from "./store";

export type Viewer = "public" | "legitimate" | "authority" | "owner";

/** Kept so callers can check; the local API is always the backend. */
export const databaseConfigured = true;

const API_KEY: Record<Viewer, string | null> = {
  public: null,
  legitimate: "demo-recycler",
  authority: "demo-authority",
  owner: "demo-owner",
};
const apiHeaders = (viewer: Viewer): Record<string, string> => (API_KEY[viewer] ? { "X-API-Key": API_KEY[viewer] as string } : {});

const VISIBILITY = Object.fromEntries(STEPS.flatMap((s) => s.fields.map((f) => [f.key, f.visibility])));

/** The API adds withheld (keys the role may not see) and role; the editor's Passport has neither. */
function fromApi(d: Passport & { withheld?: string[]; role?: string }): Passport {
  const p: Partial<typeof d> = { ...d };
  delete p.withheld;
  delete p.role;
  return p as Passport;
}

export async function savePassport(p: Passport): Promise<"saved" | "conflict"> {
  const res = await fetch(`/api/web/passports/${encodeURIComponent(p.id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...apiHeaders("owner") },
    body: JSON.stringify({ passport: p, visibility: VISIBILITY }),
  });
  if (res.status === 409) return "conflict";
  if (!res.ok) throw new Error(`Save failed: ${res.status}`);
  return "saved";
}

/** As the owner: every passport, drafts included. Anyone else: published passports, fields they may see. */
export async function loadPassports(viewer: Viewer = "owner"): Promise<Passport[]> {
  const res = await fetch("/api/web/passports", { headers: apiHeaders(viewer), cache: "no-store" });
  if (!res.ok) throw new Error(`Load failed: ${res.status}`);
  return (await res.json()).map(fromApi);
}

/** null when this viewer may not see the passport (not there, or a draft and not the owner). */
export async function loadPassport(id: string, viewer: Viewer): Promise<Passport | null> {
  const res = await fetch(`/api/web/passports/${encodeURIComponent(id)}`, { headers: apiHeaders(viewer), cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Load failed: ${res.status}`);
  return fromApi(await res.json());
}

/** "Reset demo data": delete the owner's passports. */
export async function clearPassports(): Promise<void> {
  const res = await fetch("/api/web/passports", { method: "DELETE", headers: apiHeaders("owner") });
  if (!res.ok) throw new Error(`Reset failed: ${res.status}`);
}
