"use client";

import Link from "next/link";
import { useState } from "react";
import { Car, Scooter, Factory, Smartphone, CarFront, ChevronRight, Check, X, Search, Plus, Lock, RotateCcw, Zap, Server } from "lucide-react";
import type { Category, Scope } from "@/lib/fields";
import { CATEGORY_INFO, EMPTY_SCOPE, evaluateScope } from "@/lib/scope";
import { SAMPLE_BATTERIES } from "@/lib/samples";
import { useCatalogue } from "@/lib/backend";
import { resetDemo, usePassports } from "@/lib/store";
import { cellSummary, passportCells } from "@/lib/mobile";
import { MiniBattery } from "./Battery";
import { Frame, Sheet, TopBar, cx } from "./ui";

const CAT_ICON: Record<Category, typeof Car> = { EV: Car, LMT: Scooter, Industrial: Factory, Portable: Smartphone, SLI: CarFront };

/* ---------------- Passports ---------------- */

export function PassportList() {
  const passports = usePassports();
  return (
    <Frame>
      <TopBar
        title="Passports"
        right={
          <button onClick={resetDemo} aria-label="Reset demo data" title="Reset demo data" className="grid size-10 cursor-pointer place-items-center rounded-full bg-ink-2 text-fg-2 active:scale-90">
            <RotateCcw className="size-[18px]" />
          </button>
        }
      />
      <div className="grid grid-cols-1 gap-2.5 px-5 pt-2">
        {passports.map((p, i) => {
          const cells = passportCells(p);
          const s = cellSummary(cells);
          const Icon = p.scope.category ? CAT_ICON[p.scope.category] : Zap;
          return (
            <Link key={p.id} href={`/m/passports/${p.id}`} className="m-tile m-fade-up flex items-center gap-3 p-4" style={{ ["--d" as string]: i }}>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-ink-3">
                <Icon className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-[15px] font-medium leading-snug">{p.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-fg-3">
                  <span className={p.status === "published" ? "text-charge" : ""}>{p.status === "published" ? "● Live" : "○ Draft"}</span>
                  {s.missing > 0 && <span className="text-gap">{s.missing} gaps</span>}
                  {s.draft > 0 && <span className="text-review">{s.draft} to review</span>}
                </div>
              </div>
              <MiniBattery pct={s.pct} cells={cells} />
              <ChevronRight className="size-5 text-fg-3" />
            </Link>
          );
        })}
        <Link href="/m/new" className="m-btn m-btn-ghost mt-2 w-full">
          <Plus /> New passport
        </Link>
      </div>
    </Frame>
  );
}

/* ---------------- Do I need a passport? ---------------- */

export function ScopeCheckMobile() {
  const [scope, setScope] = useState<Scope>(EMPTY_SCOPE);
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const res = evaluateScope(scope);
  const set = (patch: Partial<Scope>) => setScope((s) => ({ ...s, ...patch }));

  const needsDetail = scope.category === "LMT" || scope.category === "Industrial";
  const href = `/m/new?category=${res.effectiveCategory ?? scope.category ?? ""}${scope.energyKwh != null ? `&kwh=${scope.energyKwh}` : ""}${scope.massKg != null ? `&mass=${scope.massKg}` : ""}${scope.sealed != null ? `&sealed=${scope.sealed ? 1 : 0}` : ""}`;

  return (
    <Frame>
      <TopBar back="/m" title="Do I need a passport?" />
      <div className="px-5">
        <div className="mb-5 flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className={cx("h-1.5 flex-1 rounded-full transition-colors duration-500", i <= step ? "bg-charge" : "bg-ink-3")} />
          ))}
        </div>

        {step === 0 && (
          <div className="grid grid-cols-2 gap-3">
            {(Object.keys(CATEGORY_INFO) as Category[]).map((c, i) => {
              const Icon = CAT_ICON[c];
              return (
                <button
                  key={c}
                  onClick={() => {
                    set({ category: c, energyKwh: c === "Industrial" ? 10 : scope.energyKwh, massKg: c === "LMT" ? 3 : scope.massKg, sealed: c === "LMT" ? true : scope.sealed });
                    setStep(c === "LMT" || c === "Industrial" ? 1 : 2);
                  }}
                  className={cx("m-tile m-pop flex aspect-square cursor-pointer flex-col items-center justify-center gap-3 p-3", i === 4 && "col-span-2 aspect-[2.2]")}
                  style={{ ["--d" as string]: i }}
                >
                  <Icon className="size-10" strokeWidth={1.5} />
                  <span className="text-center text-[14px] font-semibold leading-tight">{CATEGORY_INFO[c].short === "SLI" ? "Car starter" : CATEGORY_INFO[c].short === "LMT" ? "E-bike, scooter" : CATEGORY_INFO[c].short === "EV" ? "Electric vehicle" : CATEGORY_INFO[c].short}</span>
                </button>
              );
            })}
          </div>
        )}

        {step === 1 && needsDetail && (
          <div className="m-fade-up grid gap-6 pt-4">
            {scope.category === "Industrial" ? (
              <Slider label="Energy" unit="kWh" min={0.5} max={50} step={0.5} value={scope.energyKwh ?? 10} onChange={(v) => set({ energyKwh: v })} mark={2} />
            ) : (
              <>
                <Slider label="Weight" unit="kg" min={1} max={40} step={0.5} value={scope.massKg ?? 3} onChange={(v) => set({ massKg: v })} mark={25} />
                <div className="grid grid-cols-2 gap-3">
                  {[true, false].map((v) => (
                    <button key={String(v)} onClick={() => set({ sealed: v })} className={cx("m-tile flex h-16 cursor-pointer items-center justify-center gap-2 text-[15px] font-semibold", scope.sealed === v && "!border-charge text-charge")}>
                      {v ? <Lock className="size-5" /> : <X className="size-5" />} {v ? "Sealed" : "Not sealed"}
                    </button>
                  ))}
                </div>
                {scope.sealed === false || (scope.massKg ?? 0) > 25 ? (
                  <Slider label="Energy" unit="kWh" min={0.5} max={50} step={0.5} value={scope.energyKwh ?? 3} onChange={(v) => set({ energyKwh: v })} mark={2} />
                ) : null}
              </>
            )}
            <button onClick={() => setStep(2)} className="m-btn m-btn-light w-full">
              Check
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="grid justify-items-center gap-5 pt-8 text-center">
            <div
              className={cx("m-pop grid size-36 place-items-center rounded-full", res.needsPassport ? "bg-charge text-[#04120c] shadow-[0_0_80px_rgba(52,227,154,.5)]" : "bg-ink-3 text-fg")}
            >
              {res.needsPassport ? <Check className="size-20" strokeWidth={2.2} /> : <X className="size-20" strokeWidth={2.2} />}
            </div>
            <h1 className="m-fade-up text-[30px] font-semibold leading-tight" style={{ ["--d" as string]: 2 }}>
              {res.needsPassport ? "Passport needed" : "No passport needed"}
            </h1>
            <p className="m-fade-up max-w-[300px] text-[14px] text-fg-2" style={{ ["--d" as string]: 3 }}>
              {res.reason}
            </p>
            {res.approxFields && (
              <div className="m-fade-up num rounded-full bg-ink-2 px-4 py-2 text-[13px]" style={{ ["--d" as string]: 4 }}>
                {res.approxFields} fields · 18 Feb 2027
              </div>
            )}
            <div className="mt-4 grid w-full gap-2">
              {res.needsPassport && (
                <Link href={href} className="m-btn m-btn-charge w-full">
                  <Zap /> Create it
                </Link>
              )}
              <button
                onClick={() => {
                  setScope(EMPTY_SCOPE);
                  setStep(0);
                }}
                className="m-btn m-btn-ghost w-full"
              >
                <RotateCcw /> Again
              </button>
            </div>
            <p className="text-[11px] text-fg-3">Not legal advice.</p>
          </div>
        )}
      </div>
    </Frame>
  );
}

function Slider({ label, unit, min, max, step, value, onChange, mark }: { label: string; unit: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; mark: number }) {
  const markPct = ((mark - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[14px] text-fg-2">{label}</span>
        <span className="num text-[44px] font-bold leading-none tracking-tight">
          {value}
          <span className="ml-1 text-[16px] text-fg-2">{unit}</span>
        </span>
      </div>
      <div className="relative mt-4">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--color-charge)]" aria-label={label} />
        <span className="absolute -bottom-5 text-[10.5px] text-fg-3" style={{ left: `calc(${markPct}% - 12px)` }}>
          | {mark} {unit}
        </span>
      </div>
    </div>
  );
}

/* ---------------- Find ---------------- */

type Row = {
  id: string; name: string; category: Category; chemistry: string; energyKwh: number; massKg: number; voltage: string; usedIn: string;
  needsPassport: boolean; supplier: string; country: string; readiness: number; serial?: string; missing?: number;
};

export function Find() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | null>(null);
  const [open, setOpen] = useState<Row | null>(null);
  const live = useCatalogue();
  // Real readiness from the passport API; suppliers are the fictional sample names. Sample data alone when the API is off.
  const rows: Row[] = live
    ? live.map((r) => {
        const sample = SAMPLE_BATTERIES.find((b) => b.id === r.id);
        return { ...r, supplier: sample?.supplier ?? "Example supplier", country: sample?.country ?? "EU", readiness: r.readyPct };
      })
    : SAMPLE_BATTERIES.map((b) => ({ ...b, serial: undefined, missing: undefined }));
  const list = rows.filter((b) => b.needsPassport && (!cat || b.category === cat) && (!q || `${b.name} ${b.chemistry} ${b.usedIn} ${b.supplier}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <Frame>
      <TopBar
        title="Find batteries"
        right={live && <span className="flex items-center gap-1.5 rounded-full bg-charge/12 px-2.5 py-1 text-[11px] font-medium text-charge"><Server className="size-3.5" /> Live</span>}
      />
      <div className="px-5">
        <div className="flex h-12 items-center gap-2 rounded-full border border-edge bg-ink-1 px-4">
          <Search className="size-5 text-fg-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chemistry, use, supplier" className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-3" />
        </div>
        <div className="m-noscroll -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
          {([null, "EV", "LMT", "Industrial"] as (Category | null)[]).map((c) => {
            const Icon = c ? CAT_ICON[c] : Zap;
            return (
              <button
                key={c ?? "all"}
                onClick={() => setCat(c)}
                className={cx("flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-[13.5px] font-medium transition active:scale-95", cat === c ? "border-fg bg-fg text-ink" : "border-edge bg-ink-1 text-fg-2")}
              >
                <Icon className="size-4" /> {c ? CATEGORY_INFO[c].short : "All"}
              </button>
            );
          })}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2.5">
          {list.map((b, i) => {
            const Icon = CAT_ICON[b.category];
            return (
              <button key={b.id} onClick={() => setOpen(b)} className="m-tile m-fade-up cursor-pointer p-4 text-left" style={{ ["--d" as string]: Math.min(i, 8) }}>
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink-3">
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[15px] font-medium leading-snug">{b.name}</div>
                    <div className="text-[12px] text-fg-3">
                      {b.supplier} · {b.country}
                    </div>
                  </div>
                  <MiniBattery pct={b.readiness} />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[b.chemistry, `${b.energyKwh} kWh`, b.voltage, `${b.massKg} kg`].map((t) => (
                    <span key={t} className="num rounded-lg bg-ink-2 px-2 py-1 text-[11.5px] text-fg-2">
                      {t}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name}>
        {open && (
          <div className="grid gap-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-fg-3">
                {open.supplier} · {open.country}
              </span>
              <MiniBattery pct={open.readiness} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Chemistry", open.chemistry],
                ["Energy", `${open.energyKwh} kWh`],
                ["Voltage", open.voltage],
                ["Mass", `${open.massKg} kg`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-ink-2 p-3">
                  <div className="text-[11.5px] text-fg-3">{k}</div>
                  <div className="num text-[17px] font-semibold">{v}</div>
                </div>
              ))}
            </div>
            {open.missing !== undefined && (
              <div className="flex items-center justify-between rounded-2xl bg-ink-2 p-3 text-[13px]">
                <span className="text-fg-3">Passport</span>
                <span className="num font-medium">{open.readiness}% ready · {open.missing} gaps</span>
              </div>
            )}
            <div className="flex items-center gap-2 rounded-2xl border border-edge p-3 text-[13px] text-fg-2">
              <Lock className="size-4 shrink-0" /> Dismantling and health data need legitimate interest.
            </div>
            {open.serial && (
              <Link href={`/m/p/${encodeURIComponent(open.serial)}`} className="m-btn m-btn-charge w-full">
                Open passport <ChevronRight className="size-4" />
              </Link>
            )}
            <button className="m-btn m-btn-light w-full" onClick={() => setOpen(null)}>
              Request missing data <span className="rounded bg-ink/10 px-1.5 text-[10px] uppercase tracking-wider">soon</span>
            </button>
          </div>
        )}
      </Sheet>
    </Frame>
  );
}
