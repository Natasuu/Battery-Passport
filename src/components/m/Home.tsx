"use client";

import Link from "next/link";
import { Activity, ChevronRight, CircleHelp, ScanLine, Search, Camera } from "lucide-react";
import { useBackendPassport } from "@/lib/backend";
import { usePassports } from "@/lib/store";
import { passportCells, cellSummary } from "@/lib/mobile";
import { daysUntilDeadline } from "@/lib/scope";
import { useClientValue } from "@/lib/useClient";
import { ChargeBattery, MiniBattery } from "./Battery";
import { AiChip, Frame, Spark } from "./ui";
import { AskBar } from "./Assistant";

export function Home() {
  const passports = usePassports();
  const days = useClientValue(() => daysUntilDeadline(), 70);
  const all = passports.flatMap((p) => passportCells(p).map((c) => ({ ...c, key: `${p.id}:${c.key}` })));
  const fleet = cellSummary(all);

  return (
    <Frame>
      <header className="flex items-center gap-3 px-5 pt-[max(env(safe-area-inset-top),16px)]">
        <Logo />
        <span className="font-tight text-[17px] font-semibold">Passport</span>
        <span className="ml-auto" />
        <AiChip />
      </header>

      {/* Hero: fleet charge + deadline */}
      <section className="m-fade-up px-5 pt-6">
        <div className="flex items-end justify-between">
          <div>
            <div className="num text-[76px] font-bold leading-[0.85] tracking-[-0.05em]">
              {fleet.pct}
              <span className="ml-1 text-[28px] text-fg-2">%</span>
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[13px] text-fg-2">
              <BatteryDot /> passport-ready
            </div>
          </div>
          <DeadlineRing days={days} />
        </div>
        <div className="mt-5">
          <ChargeBattery cells={all} rows={3} />
        </div>
      </section>

      {/* Ask Claude about everything on this screen */}
      <section className="mt-5 px-5">
        <AskBar passports={passports} />
      </section>

      {/* Actions: icons first */}
      <section className="mt-7 grid grid-cols-2 gap-3 px-5">
        <Action href="/m/scan" icon={<ScanLine className="size-7" />} label="Scan QR" tone="charge" d={1} />
        <Action href="/m/new" icon={<Camera className="size-7" />} label="Snap datasheet" tone="spark" ai d={2} />
        <Action href="/m/check" icon={<CircleHelp className="size-7" />} label="Need one?" d={3} />
        <Action href="/m/find" icon={<Search className="size-7" />} label="Find batteries" d={4} />
      </section>

      {/* Passports */}
      <section className="mt-8 px-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[19px] font-semibold">Your passports</h2>
          <Link href="/m/passports" className="text-[13px] text-fg-2">
            All
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-2.5">
          {passports.slice(0, 4).map((p, i) => {
            const cells = passportCells(p);
            const s = cellSummary(cells);
            return (
              <Link
                key={p.id}
                href={`/m/passports/${p.id}`}
                className="m-tile m-fade-up flex items-center gap-3 p-4"
                style={{ ["--d" as string]: i + 4 }}
              >
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[15px] font-medium leading-snug">{p.name}</div>
                  <div className="mt-1 flex items-center gap-2 text-[12px] text-fg-3">
                    <span className={p.status === "published" ? "text-charge" : ""}>{p.status === "published" ? "● Live" : "○ Draft"}</span>
                    {s.missing > 0 && <span className="text-gap">{s.missing} gaps</span>}
                  </div>
                </div>
                <MiniBattery pct={s.pct} cells={cells} />
                <ChevronRight className="size-5 text-fg-3" />
              </Link>
            );
          })}
        </div>
      </section>

      <LiveBattery />
    </Frame>
  );
}

/** The pipeline passport from the passport API, with BMS readings. Hidden when the API is off. */
const LIVE_SERIAL = "EBW-P77-26110042";

function LiveBattery() {
  const b = useBackendPassport(LIVE_SERIAL, "recycle");
  if (!b) return null;
  const { passport: p, live } = b;
  return (
    <section className="mt-8 px-5 pb-8">
      <h2 className="mb-3 text-[19px] font-semibold">On the road</h2>
      <Link href={`/m/p/${LIVE_SERIAL}`} className="m-tile m-fade-up block p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-charge/12 text-charge">
            <Activity className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-[15px] font-medium leading-snug">{p.name}</div>
            <div className="num text-[12px] text-fg-3">{LIVE_SERIAL}</div>
          </div>
          <ChevronRight className="size-5 text-fg-3" />
        </div>
        {live && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              ["Health", live.soce !== undefined ? `${Math.round(live.soce)}%` : "—"],
              ["Cycles", live.cycles ?? "—"],
              ["Alerts", live.events.length],
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-xl bg-ink-2 px-3 py-2">
                <div className="text-[11px] text-fg-3">{k}</div>
                <div className="num text-[16px] font-semibold">{v}</div>
              </div>
            ))}
          </div>
        )}
      </Link>
    </section>
  );
}

function Action({ href, icon, label, tone, ai, d }: { href: string; icon: React.ReactNode; label: string; tone?: "charge" | "spark"; ai?: boolean; d: number }) {
  return (
    <Link href={href} className={`m-tile m-pop relative flex aspect-[1.25] flex-col justify-between p-4 ${ai ? "m-ai-glow" : ""}`} style={{ ["--d" as string]: d }}>
      <span
        className="grid size-12 place-items-center rounded-2xl"
        style={{
          background: tone === "charge" ? "rgba(52,227,154,.14)" : tone === "spark" ? "rgba(217,119,87,.16)" : "var(--color-ink-3)",
          color: tone === "charge" ? "var(--color-charge)" : tone === "spark" ? "var(--color-spark)" : "var(--color-fg)",
        }}
      >
        {icon}
      </span>
      <span className="flex items-center gap-1.5 text-[15px] font-semibold">
        {label}
        {ai && <Spark className="size-3.5 text-spark" />}
      </span>
    </Link>
  );
}

function DeadlineRing({ days }: { days: number }) {
  const total = 365;
  const r = 34;
  const full = 2 * Math.PI * r;
  const left = Math.min(1, days / total);
  return (
    <div className="relative size-[88px]" aria-label={`${days} days until 18 February 2027`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="6" className="m-ring-track" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          strokeWidth="6"
          className="m-ring-bar"
          strokeDasharray={full}
          strokeDashoffset={full * left}
          style={{ ["--full" as string]: full, stroke: days < 90 ? "var(--color-review)" : undefined }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center leading-none">
        <div>
          <div className="num text-[22px] font-bold">{days}</div>
          <div className="mt-1 text-[10px] uppercase tracking-[0.12em] text-fg-3">days</div>
        </div>
      </div>
    </div>
  );
}

function BatteryDot() {
  return <span className="inline-block size-2 rounded-full bg-charge shadow-[0_0_10px_var(--color-charge)]" />;
}

export function Logo() {
  return (
    <svg width="30" height="20" viewBox="0 0 28 18" aria-hidden>
      <rect x="1" y="1" width="22" height="16" rx="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="24" y="6" width="3" height="6" rx="1.2" fill="currentColor" />
      <rect x="4" y="4" width="4" height="10" rx="1.2" fill="var(--color-charge)" />
      <rect x="9.5" y="4" width="4" height="10" rx="1.2" fill="var(--color-charge)" />
      <rect x="15" y="4" width="4" height="10" rx="1.2" fill="var(--color-gap)" opacity=".9" />
    </svg>
  );
}
