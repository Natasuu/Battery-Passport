"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useClientValue } from "@/lib/useClient";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Lock, ShieldCheck, Pencil, FileText, CheckCircle2, Server, HardDrive } from "lucide-react";
import { STEPS, isFilled, isRequired, VISIBILITY_HELP, VISIBILITY_LABEL, type Field, type Value, type Visibility } from "@/lib/fields";
import { CATEGORY_INFO } from "@/lib/scope";
import { usePassport, useSyncState } from "@/lib/store";
import { loadPassport, type Viewer } from "@/lib/passportDb";
import type { Passport } from "@/lib/store";
import { Badge, Card, Soon, StatusPill, cx } from "./ui";
import { Logo } from "./AppShell";
import { AskBattery } from "./AskBattery";


const VIEWERS: { id: Viewer; label: string }[] = [
  { id: "public", label: "Public" },
  { id: "legitimate", label: "Recycler / repairer" },
  { id: "authority", label: "Authority" },
  { id: "owner", label: "Owner" },
];

function canSee(viewer: Viewer, v: Visibility) {
  if (viewer === "owner" || viewer === "authority") return true;
  if (viewer === "legitimate") return v !== "authority";
  return v === "public";
}

function show(f: Field, v: Value) {
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (!isFilled(v)) return "—";
  return f.unit ? `${v} ${f.unit}` : String(v);
}

/** What the assistant may read: only the fields this viewer can see, plus the gaps. */
function buildContext(p: { name: string; status: string; scope: Parameters<typeof isRequired>[1]; values: Record<string, Value>; sources: Record<string, string>; id: string }, viewer: Viewer) {
  const lines = [`Battery: ${p.name} (passport ${p.id}, ${p.status})`, `Viewer: ${viewer}`];
  for (const s of STEPS) {
    lines.push(`\n## ${s.title}`);
    for (const f of s.fields) {
      if (f.requirement === "later") continue;
      if (f.requirement === "conditional" && !isRequired(f, p.scope, p.values)) continue;
      if (!canSee(viewer, f.visibility)) {
        lines.push(`- ${f.label}: Restricted (${VISIBILITY_LABEL[f.visibility]})`);
        continue;
      }
      const v = p.values[f.key];
      lines.push(isFilled(v) ? `- ${f.label}: ${show(f, v)}${p.sources[f.key] ? ` [source: ${p.sources[f.key]}]` : ""}` : `- ${f.label}: Not provided`);
    }
  }
  return lines.join("\n");
}

export function PassportView({ id }: { id: string }) {
  const local = usePassport(id);
  const sync = useSyncState();
  const params = useSearchParams();
  const asParam = params.get("as");
  const [viewer, setViewer] = useState<Viewer>(VIEWERS.some((v) => v.id === asParam) ? (asParam as Viewer) : "public");
  const url = useClientValue(() => `${window.location.origin}/passport/${encodeURIComponent(id)}`, "");

  // The server filters fields by role, so a viewer only receives what it may see.
  // Refetch when the local copy finishes saving, so a just-published passport shows up.
  const key = `${id}:${viewer}`;
  const [result, setResult] = useState<{ key: string; data: Passport | null; offline: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    loadPassport(id, viewer).then(
      (data) => live && setResult({ key, data, offline: false }),
      () => live && setResult({ key, data: null, offline: true }),
    );
    return () => {
      live = false;
    };
  }, [id, viewer, key, sync]);
  const loading = result?.key !== key;
  const server = loading ? null : result?.data ?? null;
  // Without a server copy, this browser's own copy is shown only to the owner, in the editor's
  // preview (?preview=1), or when the server can't be reached. Everyone else gets "not found".
  const preview = params.has("preview");
  const offline = !loading && !!result?.offline;
  const p = server ?? (preview || viewer === "owner" || offline ? local : undefined);

  if (!p && loading) return <div className="min-h-screen bg-am-50" />;

  if (!p)
    return (
      <div className="grid min-h-screen place-items-center text-center">
        <div>
          <p className="text-[15px] font-medium text-am-900">{local ? "This passport isn't published yet" : "No passport with this ID"}</p>
          <Link href="/" className="mt-2 inline-block text-[13px] text-am-600 underline">
            Go home
          </Link>
        </div>
      </div>
    );

  const cat = p.scope.category ? CATEGORY_INFO[p.scope.category] : null;

  return (
    <div className="min-h-screen bg-am-50">
      <header className="border-b border-am-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-2 sm:h-14 sm:flex-row sm:items-center sm:gap-3 sm:px-6 sm:py-0">
          <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[13px] text-am-600 hover:text-am-950">
            <ArrowLeft className="size-3.5" /> <Logo className="size-6" /> Battery Passport
          </Link>
          <div className="flex min-w-0 items-center gap-2 sm:ml-auto">
            <span className="hidden text-[12px] text-am-500 sm:inline">View as</span>
            <div className="flex min-w-0 flex-1 overflow-x-auto rounded-lg border border-am-200 bg-am-50 p-0.5 sm:flex-none">
              {VIEWERS.map((v) => (
                <button
                  key={v.id}
                  onClick={() => setViewer(v.id)}
                  className={cx(
                    "h-8 shrink-0 whitespace-nowrap rounded-md px-2.5 text-[12.5px] transition-all sm:h-7",
                    viewer === v.id ? "bg-white font-medium text-am-950 shadow-sm ring-1 ring-am-200" : "text-am-500 hover:text-am-800"
                  )}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        {!loading && (
          <p className="mb-3 flex items-center gap-1.5 text-[12px] text-am-500">
            {server ? (
              <>
                <Server className="size-3.5" strokeWidth={1.75} /> From the passport database, as {VIEWERS.find((v) => v.id === viewer)?.label.toLowerCase()}
              </>
            ) : (
              <>
                <HardDrive className="size-3.5" strokeWidth={1.75} />
                {offline
                    ? "Passport database not reachable. Showing the copy in this browser."
                    : "Preview from this browser. Not in the passport database for this view yet."}
              </>
            )}
          </p>
        )}
        {p.status === "draft" && (
          <div className="mb-6 rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-[13px] text-warn">
            Preview of a draft. This passport isn&apos;t public yet.
          </div>
        )}

        <Card className="overflow-hidden">
          <div className="flex flex-col gap-6 p-5 sm:gap-8 sm:p-8 md:flex-row md:items-start">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={p.status} />
              {cat && <Badge>{cat.label}</Badge>}
              <Badge>EU Regulation 2023/1542</Badge>
            </div>
            <h1 className="mt-4 text-[30px] font-semibold leading-tight text-am-950">{p.name}</h1>
            <p className="mt-1 text-[14px] text-am-600">
              {String(p.values.manufacturerName ?? "Manufacturer not set")} · Model {String(p.values.modelIdentifier ?? "—")}
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-am-200 bg-am-200 sm:grid-cols-4">
              <Kpi k="Chemistry" v={String(p.values.batteryChemistry ?? "—")} />
              <Kpi k="Capacity" v={p.values.ratedCapacity ? `${p.values.ratedCapacity} Ah` : "—"} />
              <Kpi k="Nominal voltage" v={p.values.nominalVoltage ? `${p.values.nominalVoltage} V` : "—"} />
              <Kpi k="Made in" v={String(p.values.manufacturingPlace ?? "—")} />
            </dl>
          </div>
          <div className="flex shrink-0 flex-col items-center gap-2 self-center md:self-start">
            <div className="rounded-xl border border-am-200 bg-white p-3">{url && <QRCodeSVG value={url} size={132} fgColor="#1a161d" />}</div>
            <span className="text-[11.5px] text-am-500">Scan to open this passport</span>
          </div>
          </div>
          <div className="flex flex-col gap-3 border-t border-am-100 bg-am-50/70 px-5 py-3.5 sm:px-8 md:flex-row md:items-center md:justify-between md:gap-6">
            <p className="order-2 text-[12px] leading-relaxed text-am-500 md:order-1">
              Passport ID <span className="font-mono text-am-600">{p.id}</span> · Placed on the EU market by {String(p.values.operatorName ?? "—")}
            </p>
            <div className="order-1 md:order-2">
              <AskBattery name={p.name} viewerLabel={VIEWERS.find((v) => v.id === viewer)?.label ?? "Public"} context={buildContext(p, viewer)} className="w-full justify-center md:w-auto" />
            </div>
          </div>
        </Card>

        {viewer === "owner" && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-am-200 bg-white px-4 py-3 text-[13px]">
            <span className="text-am-600">You are the responsible economic operator for this passport.</span>
            <Link href={`/passports/${p.id}/edit`} className="inline-flex items-center gap-1.5 font-medium text-am-900 hover:underline">
              <Pencil className="size-3.5" /> Edit passport
            </Link>
          </div>
        )}

        <div className="mt-6 space-y-4">
          {STEPS.map((s) => {
            const fields = s.fields.filter((f) => f.requirement !== "later" && (f.requirement !== "conditional" || isRequired(f, p.scope, p.values)));
            const visible = fields.filter((f) => canSee(viewer, f.visibility));
            const hidden = fields.filter((f) => !canSee(viewer, f.visibility));
            return (
              <Card key={s.id} className="overflow-hidden">
                <div className="border-b border-am-100 px-6 py-3.5">
                  <h2 className="text-[15px] font-semibold text-am-950">{s.title}</h2>
                </div>
                <dl className="divide-y divide-am-100">
                  {visible.map((f) => (
                    <div key={f.key} className="grid gap-1 px-6 py-3 sm:grid-cols-[260px_1fr]">
                      <dt className="flex items-center gap-1.5 text-[13px] text-am-500">
                        {f.label}
                        {f.visibility !== "public" && (f.visibility === "authority" ? <ShieldCheck className="size-3 text-am-400" /> : <Lock className="size-3 text-am-400" />)}
                      </dt>
                      <dd className="text-[13.5px] text-am-900">
                        {f.type === "file" && isFilled(p.values[f.key]) ? (
                          <span className="inline-flex items-center gap-1.5">
                            <FileText className="size-3.5 text-am-400" /> {String(p.values[f.key])}
                          </span>
                        ) : f.type === "boolean" && p.values[f.key] === true ? (
                          <span className="inline-flex items-center gap-1.5">
                            <CheckCircle2 className="size-3.5 text-ok" /> Yes
                          </span>
                        ) : (
                          show(f, p.values[f.key])
                        )}
                      </dd>
                    </div>
                  ))}
                  {(["legitimate", "authority"] as Visibility[]).map((vis) => {
                    const group = hidden.filter((f) => f.visibility === vis);
                    if (!group.length) return null;
                    return (
                      <div key={vis} className="flex flex-wrap items-center gap-3 bg-am-50 px-6 py-3.5">
                        {vis === "authority" ? <ShieldCheck className="size-4 text-am-400" strokeWidth={1.75} /> : <Lock className="size-4 text-am-400" strokeWidth={1.75} />}
                        <div className="flex-1 text-[13px]">
                          <span className="font-medium text-am-800">
                            {group.length} restricted {group.length === 1 ? "field" : "fields"}
                          </span>
                          <span className="text-am-500">: {group.map((f) => f.label.toLowerCase()).join(", ")}</span>
                          <div className="text-[12px] text-am-500">Visible to {VISIBILITY_HELP[vis].replace(/^./, (c) => c.toLowerCase())}</div>
                        </div>
                        {vis === "legitimate" && (
                          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-am-500">
                            Request access <Soon />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </dl>
              </Card>
            );
          })}
        </div>

        <p className="mt-8 text-center text-[12px] text-am-500">Prototype. Sample data, not a real product passport.</p>
      </main>
    </div>
  );
}

function Kpi({ k, v }: { k: string; v: string }) {
  return (
    <div className="bg-white px-4 py-3">
      <dt className="text-[11.5px] text-am-500">{k}</dt>
      <dd className="mt-0.5 break-words font-display text-[16px] font-semibold text-am-950">{v}</dd>
    </div>
  );
}
