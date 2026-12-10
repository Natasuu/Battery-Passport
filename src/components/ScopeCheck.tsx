"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Car, Bike, Factory, Plug, KeyRound, CheckCircle2, CircleSlash } from "lucide-react";
import type { Category, Scope } from "@/lib/fields";
import { CATEGORY_INFO, EMPTY_SCOPE, evaluateScope } from "@/lib/scope";
import { createPassport } from "@/lib/store";
import { Button, Card, cx } from "./ui";

const ICONS: Record<Category, typeof Car> = { EV: Car, LMT: Bike, Industrial: Factory, Portable: Plug, SLI: KeyRound };

type Q = "category" | "size" | "usage" | "result";

export function ScopeCheck({ mode }: { mode: "check" | "create" }) {
  const router = useRouter();
  const [scope, setScope] = useState<Scope>(EMPTY_SCOPE);
  const [q, setQ] = useState<Q>("category");
  const [name, setName] = useState("");
  const set = (patch: Partial<Scope>) => setScope((s) => ({ ...s, ...patch }));
  const result = evaluateScope(scope);

  const needsSize = scope.category === "LMT" || scope.category === "Industrial";
  const order: Q[] = ["category", ...(needsSize ? (["size"] as Q[]) : []), ...(result.needsPassport ? (["usage"] as Q[]) : []), "result"];
  const idx = order.indexOf(q);
  const next = () => setQ(order[Math.min(idx + 1, order.length - 1)]);
  const back = () => setQ(order[Math.max(idx - 1, 0)]);

  const canContinue =
    q === "category"
      ? !!scope.category
      : q === "size"
        ? scope.category === "LMT"
          ? scope.massKg !== null && scope.sealed !== null
          : scope.energyKwh !== null
        : true;

  function start() {
    const p = createPassport(name, { ...scope, category: result.effectiveCategory });
    router.push(`/passports/${p.id}/edit`);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center gap-1.5">
        {order.map((o, i) => (
          <span key={o} className={cx("h-1 flex-1 rounded-full transition-colors", i <= idx ? "bg-am-700" : "bg-am-200")} />
        ))}
      </div>

      <Card className="p-5 sm:p-8">
        {q === "category" && (
          <>
            <Eyebrow n={1} />
            <h2 className="text-[22px] font-semibold text-am-950">What kind of battery is it?</h2>
            <p className="mt-1.5 text-[14px] text-am-600">Pick the use it was designed for. If it sits inside a product, pick the product.</p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {(Object.keys(CATEGORY_INFO) as Category[]).map((c) => {
                const Icon = ICONS[c];
                const on = scope.category === c;
                return (
                  <button
                    key={c}
                    onClick={() => set({ category: c })}
                    className={cx(
                      "flex items-start gap-3 rounded-lg border p-3.5 text-left transition-all",
                      on ? "border-am-700 bg-am-50 ring-1 ring-am-700" : "border-am-200 hover:border-am-300 hover:bg-am-50"
                    )}
                  >
                    <span className={cx("grid size-8 shrink-0 place-items-center rounded-md", on ? "bg-am-900 text-white" : "bg-am-100 text-am-600")}>
                      <Icon className="size-4" strokeWidth={1.75} />
                    </span>
                    <span>
                      <span className="block text-[14px] font-medium text-am-950">{CATEGORY_INFO[c].label}</span>
                      <span className="block text-[12.5px] text-am-500">{CATEGORY_INFO[c].examples}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {q === "size" && scope.category === "LMT" && (
          <>
            <Eyebrow n={2} />
            <h2 className="text-[22px] font-semibold text-am-950">How heavy is it, and is it sealed?</h2>
            <p className="mt-1.5 text-[14px] text-am-600">LMT batteries are sealed and weigh 25 kg or less. Anything heavier counts as industrial.</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <NumberInput label="Battery mass" unit="kg" value={scope.massKg} onChange={(v) => set({ massKg: v })} />
              <YesNo label="Is the battery sealed?" value={scope.sealed} onChange={(v) => set({ sealed: v })} />
            </div>
            {scope.massKg !== null && scope.massKg > 25 && (
              <div className="mt-4">
                <NumberInput label="Energy" unit="kWh" value={scope.energyKwh} onChange={(v) => set({ energyKwh: v })} />
              </div>
            )}
          </>
        )}

        {q === "size" && scope.category === "Industrial" && (
          <>
            <Eyebrow n={2} />
            <h2 className="text-[22px] font-semibold text-am-950">How much energy does it store?</h2>
            <p className="mt-1.5 text-[14px] text-am-600">Industrial batteries need a passport above 2 kWh.</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <NumberInput label="Energy" unit="kWh" value={scope.energyKwh} onChange={(v) => set({ energyKwh: v })} />
              <NumberInput label="Battery mass (optional)" unit="kg" value={scope.massKg} onChange={(v) => set({ massKg: v })} />
            </div>
          </>
        )}

        {q === "usage" && (
          <>
            <Eyebrow n={order.indexOf("usage") + 1} />
            <h2 className="text-[22px] font-semibold text-am-950">How is it used?</h2>
            <p className="mt-1.5 text-[14px] text-am-600">These decide which conditional fields apply, such as lifetime in cycles and battery health data.</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <YesNo label="Rechargeable, used in cycles" value={scope.rechargeable} onChange={(v) => set({ rechargeable: v })} />
              <YesNo label="Stationary storage" value={scope.stationary} onChange={(v) => set({ stationary: v })} />
              <YesNo label="Has a battery management system" value={scope.hasBms} onChange={(v) => set({ hasBms: v })} />
            </div>
          </>
        )}

        {q === "result" &&
          (result.needsPassport ? (
            <>
              <div className="flex items-center gap-2 text-ok">
                <CheckCircle2 className="size-5" strokeWidth={1.75} />
                <span className="text-[13px] font-medium">Passport needed</span>
              </div>
              <h2 className="mt-3 text-[22px] font-semibold text-am-950">This battery needs a passport by 18 February 2027</h2>
              <p className="mt-1.5 text-[14px] text-am-600">{result.reason}</p>
              <dl className="mt-6 grid grid-cols-3 divide-x divide-am-200 rounded-lg border border-am-200">
                <Stat k="Category" v={CATEGORY_INFO[result.effectiveCategory!].short} />
                <Stat k="Fields in the regulation" v={result.approxFields ?? "—"} />
                <Stat k="Responsible" v="Whoever places it on the EU market" small />
              </dl>
              <div className="mt-6">
                <label className="text-[13px] font-medium text-am-800" htmlFor="bname">
                  Name this battery
                </label>
                <input
                  id="bname"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. E-bike battery 500 Wh"
                  className="mt-1.5 h-10 w-full rounded-lg border border-am-200 bg-white px-3 text-[14px] outline-none focus:border-am-500 focus:ring-2 focus:ring-am-200"
                />
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-am-500">
                <CircleSlash className="size-5" strokeWidth={1.75} />
                <span className="text-[13px] font-medium">No passport needed</span>
              </div>
              <h2 className="mt-3 text-[22px] font-semibold text-am-950">This battery is outside the passport rules</h2>
              <p className="mt-1.5 text-[14px] text-am-600">{result.reason}</p>
            </>
          ))}

        <div className="mt-8 flex items-center justify-between border-t border-am-100 pt-5">
          <Button variant="ghost" onClick={back} disabled={idx === 0}>
            <ArrowLeft className="size-3.5" /> Back
          </Button>
          {q !== "result" ? (
            <Button onClick={next} disabled={!canContinue}>
              Continue <ArrowRight className="size-3.5" />
            </Button>
          ) : result.needsPassport ? (
            <Button onClick={start}>
              {mode === "create" ? "Create passport" : "Start the passport"} <ArrowRight className="size-3.5" />
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={() => {
                setScope(EMPTY_SCOPE);
                setQ("category");
              }}
            >
              Check another battery
            </Button>
          )}
        </div>
      </Card>
      <p className="mt-4 text-center text-[12px] text-am-500">Based on Article 77 of Regulation (EU) 2023/1542. Not legal advice.</p>
    </div>
  );
}

function Eyebrow({ n }: { n: number }) {
  return <div className="mb-2 text-[12px] font-medium text-am-500">Question {n}</div>;
}

function Stat({ k, v, small }: { k: string; v: string; small?: boolean }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-[11.5px] text-am-500">{k}</dt>
      <dd className={cx("mt-0.5 font-display font-semibold text-am-950", small ? "text-[13px] leading-snug" : "text-[18px]")}>{v}</dd>
    </div>
  );
}

function NumberInput({ label, unit, value, onChange }: { label: string; unit: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <label className="block">
      <span className="text-[13px] font-medium text-am-800">{label}</span>
      <span className="mt-1.5 flex h-10 items-center rounded-lg border border-am-200 bg-white px-3 focus-within:border-am-500 focus-within:ring-2 focus-within:ring-am-200">
        <input
          type="number"
          inputMode="decimal"
          min={0}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className="w-full bg-transparent text-[14px] outline-none"
        />
        <span className="text-[13px] text-am-500">{unit}</span>
      </span>
    </label>
  );
}

function YesNo({ label, value, onChange }: { label: string; value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <div>
      <span className="text-[13px] font-medium text-am-800">{label}</span>
      <div className="mt-1.5 grid h-10 grid-cols-2 rounded-lg border border-am-200 bg-am-50 p-0.5">
        {[true, false].map((b) => (
          <button
            key={String(b)}
            onClick={() => onChange(b)}
            className={cx("rounded-md text-[13px] transition-all", value === b ? "bg-white font-medium text-am-950 shadow-sm ring-1 ring-am-200" : "text-am-500 hover:text-am-800")}
          >
            {b ? "Yes" : "No"}
          </button>
        ))}
      </div>
    </div>
  );
}
