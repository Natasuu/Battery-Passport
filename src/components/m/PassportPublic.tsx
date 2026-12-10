"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Activity, ArrowUp, Flame, Lock, Mic, Recycle, User, Wrench, QrCode, Zap, Gauge, Thermometer, Timer, BatteryFull, FlaskConical, Droplets, TriangleExclamationPoint } from "lucide-react";
import { FIELD_BY_KEY, isFilled } from "@/lib/fields";
import { CATEGORY_INFO } from "@/lib/scope";
import { usePassport } from "@/lib/store";
import { ROLE_ACCESS, ROLE_LABEL, ROLE_QUESTIONS, passportCells, cellSummary, showValue, type Role } from "@/lib/mobile";
import { askBattery } from "@/lib/ai/client";
import { useBackendPassport, type Live } from "@/lib/backend";
import { MiniBattery } from "./Battery";
import { AiChip, Empty, Frame, Spark, TopBar, cx } from "./ui";

const ROLES: { id: Role; icon: typeof Flame }[] = [
  { id: "fire", icon: Flame },
  { id: "recycle", icon: Recycle },
  { id: "owner", icon: User },
  { id: "repair", icon: Wrench },
];

/** The big tiles each role sees first. */
const TILES: Record<Role, { key: string; icon: typeof Flame }[]> = {
  fire: [
    { key: "batteryChemistry", icon: FlaskConical },
    { key: "nominalVoltage", icon: Zap },
    { key: "ratedCapacity", icon: BatteryFull },
    { key: "idleTempMax", icon: Thermometer },
  ],
  owner: [
    { key: "expectedLifetimeCycles", icon: Timer },
    { key: "commercialWarrantyPeriod", icon: Gauge },
    { key: "ratedCapacity", icon: BatteryFull },
    { key: "nominalVoltage", icon: Zap },
  ],
  recycle: [
    { key: "batteryChemistry", icon: FlaskConical },
    { key: "detailedComposition", icon: FlaskConical },
    { key: "dismantlingInformation", icon: Wrench },
    { key: "criticalRawMaterials", icon: Recycle },
  ],
  repair: [
    { key: "sparePartReplacementDetails", icon: Wrench },
    { key: "safetyMeasures", icon: Lock },
    { key: "internalPackResistance", icon: Gauge },
    { key: "expectedLifetimeYears", icon: Timer },
  ],
};

type Msg = { who: "me" | "ai"; text: string };

type SpeechRec = { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; start: () => void };

export function PassportPublic({ id }: { id: string }) {
  const params = useSearchParams();
  const [role, setRole] = useState<Role>(() => (["fire", "recycle", "owner", "repair"].includes(params.get("role") ?? "") ? (params.get("role") as Role) : "fire"));
  const autoAsk = useRef(params.get("ask"));
  const local = usePassport(id);
  // Not a local passport: ask the passport API, which filters the data by role on the server.
  const server = useBackendPassport(local ? undefined : decodeURIComponent(id), role);
  const p = local ?? server?.passport;
  const live = server?.live ?? null;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const sendRef = useRef<((q: string) => void) | null>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs]);

  useEffect(() => {
    sendRef.current = send;
  });

  // Demo links carry a question: ask it once the passport (and, for the API, the role's data) is there.
  const readyToAsk = !!(local ?? server?.passport) && (local || server?.role !== undefined);
  useEffect(() => {
    const q = autoAsk.current;
    if (!q || !readyToAsk) return;
    autoAsk.current = null;
    const t = setTimeout(() => sendRef.current?.(q), 700);
    return () => clearTimeout(t);
  }, [readyToAsk]);

  if (!p && server === undefined) return <Frame tabs={false}><TopBar back="/m" /><div className="grid place-items-center pt-24"><Spark className="m-spark-spin size-8 text-spark" /></div></Frame>;
  if (!p) return <Frame><TopBar back="/m" /><Empty icon={<QrCode className="size-9" />} title="Passport not found" /></Frame>;

  const cells = passportCells(p);
  const s = cellSummary(cells);
  const can = (key: string) => FIELD_BY_KEY[key] && ROLE_ACCESS[role].includes(FIELD_BY_KEY[key].visibility);
  const agentText = p.values.extinguishingAgent as string | undefined;
  // Long datasheet sentences ("large amounts of water for cooling; …") get a short headline.
  const agent = agentText ? agentText.split(/[;.]/)[0].replace(/^./, (c) => c.toUpperCase()) : undefined;
  const agentMore = agentText && agent && agentText.length > agent.length + 2 ? agentText.slice(agent.length + 1).trim() : undefined;

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    setBusy(true);
    setMsgs((m) => [...m, { who: "me", text: question }, { who: "ai", text: "" }]);
    const visible = Object.fromEntries(Object.entries(p!.values).filter(([k]) => can(k)));
    try {
      await askBattery({ role, question, name: p!.name, category: p!.scope.category, values: visible }, (full) =>
        setMsgs((m) => [...m.slice(0, -1), { who: "ai", text: full }])
      );
    } catch (e) {
      setMsgs((m) => [...m.slice(0, -1), { who: "ai", text: e instanceof Error ? e.message : "Something went wrong." }]);
    }
    setBusy(false);
  }

  function listen() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Rec = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Rec) return;
    const r = new Rec();
    r.lang = navigator.language || "en-US";
    r.interimResults = false;
    r.onresult = (e) => send(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    setListening(true);
    r.start();
  }

  return (
    <Frame tabs={false}>
      <TopBar back="/m" title={<span className="text-fg-2">Battery passport</span>} right={<AiChip />} />

      {/* Identity */}
      <section className="m-fade-up px-5 pt-1">
        <div className="flex items-start gap-4">
          <div className="grid size-16 shrink-0 place-items-center rounded-[22px] bg-ink-2">
            <BatteryFull className="size-8 text-charge" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[24px] font-semibold leading-tight">{p.name}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
              {p.scope.category && <span className="rounded-full bg-ink-2 px-2.5 py-1 text-fg-2">{CATEGORY_INFO[p.scope.category].short}</span>}
              {isFilled(p.values.batteryChemistry) && <span className="rounded-full bg-ink-2 px-2.5 py-1 text-fg-2">{String(p.values.batteryChemistry)}</span>}
              <MiniBattery pct={s.pct} cells={cells} />
            </div>
          </div>
        </div>
      </section>

      {/* Who are you? */}
      <section className="mt-6 grid grid-cols-4 gap-2 px-5">
        {ROLES.map(({ id: r, icon: Icon }, i) => (
          <button
            key={r}
            onClick={() => {
              setRole(r);
              setMsgs([]);
            }}
            className={cx(
              "m-pop flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[20px] border text-[11.5px] font-medium transition active:scale-95",
              role === r ? (r === "fire" ? "border-ember bg-ember text-[#140500]" : "border-fg bg-fg text-ink") : "border-edge bg-ink-1 text-fg-2"
            )}
            style={{ ["--d" as string]: i }}
            aria-pressed={role === r}
          >
            <Icon className="size-6" strokeWidth={1.9} />
            {ROLE_LABEL[r]}
          </button>
        ))}
      </section>

      {/* Firefighter: one huge answer */}
      {role === "fire" && (
        <section className="m-pop mx-5 mt-4 rounded-[26px] bg-ember p-5 text-[#140500]">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em]">
            <Flame className="size-4" /> Extinguish with
          </div>
          <div className="mt-1 flex items-center gap-3">
            <Droplets className="size-10 shrink-0" strokeWidth={1.8} />
            <div className={cx("font-tight font-bold leading-[1.05]", (agent?.length ?? 0) > 18 ? "text-[24px]" : "text-[34px]")}>{agent ?? "Unknown"}</div>
          </div>
          {agentMore && <p className="mt-3 line-clamp-2 text-[13px] font-semibold">{agentMore}</p>}
          {isFilled(p.values.hazardousSubstances) && <p className="mt-2 line-clamp-3 text-[13px] font-medium opacity-85">{String(p.values.hazardousSubstances)}</p>}
        </section>
      )}

      {/* Data tiles */}
      <section className="mt-4 grid grid-cols-2 gap-2 px-5">
        {TILES[role].map(({ key, icon: Icon }, i) => {
          const f = FIELD_BY_KEY[key];
          const ok = can(key);
          const v = p.values[key];
          return (
            <div key={key} className="m-tile m-fade-up p-4" style={{ ["--d" as string]: i }}>
              <Icon className={cx("size-5", ok ? "text-fg-2" : "text-fg-3")} />
              <div className="mt-3 text-[11.5px] text-fg-3">{f?.label}</div>
              {ok ? (
                <div className="num mt-0.5 line-clamp-2 text-[17px] font-semibold leading-tight">{isFilled(v) ? showValue(f, v) : "—"}</div>
              ) : (
                <div className="mt-1 flex items-center gap-1.5 text-[13px] text-fg-3">
                  <Lock className="size-3.5" /> Restricted
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Live data from the battery management system (legitimate interest only) */}
      {server && (role === "recycle" || role === "repair" ? live && <LiveCard live={live} /> : (
        <section className="m-fade-up mx-5 mt-4 flex items-center gap-3 rounded-[22px] border border-edge p-4 text-[13px] text-fg-3">
          <Activity className="size-5 shrink-0" />
          <span className="flex-1">Live health data from the battery</span>
          <Lock className="size-4" />
        </section>
      ))}

      {/* Talking QR */}
      <section className="mt-6 px-5 pb-32">
        <div className="mb-3 flex items-center gap-2">
          <Spark className="size-4 text-spark" />
          <h2 className="text-[17px] font-semibold">Ask the battery</h2>
        </div>
        <div className="grid gap-2.5">
          {msgs.map((m, i) =>
            m.who === "me" ? (
              <div key={i} className="m-fade-up ml-auto max-w-[80%] rounded-[20px] rounded-br-md bg-volt px-4 py-2.5 text-[14.5px] text-white">
                {m.text}
              </div>
            ) : (
              <div key={i} className="m-fade-up flex max-w-[90%] gap-2.5">
                <Spark className={cx("mt-1 size-4 shrink-0 text-spark", !m.text && "m-spark-spin")} />
                <div className="text-[15px] leading-relaxed">{m.text || <span className="m-dots"><span /><span /><span /></span>}</div>
              </div>
            )
          )}
          <div ref={end} />
        </div>
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {ROLE_QUESTIONS[role].map((x, i) => (
              <button key={x} onClick={() => send(x)} className="m-pop cursor-pointer rounded-full border border-spark/30 bg-spark/10 px-3.5 py-2 text-[13px] text-[#f0a387] active:scale-95" style={{ ["--d" as string]: i }}>
                {x}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Composer */}
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[440px] bg-gradient-to-t from-ink via-ink to-transparent px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-6">
        <div className={cx("flex items-center gap-2 rounded-full border bg-ink-1 py-1.5 pl-5 pr-1.5 shadow-[0_10px_40px_rgba(0,0,0,.5)]", busy ? "m-ai-glow border-transparent" : "border-edge")}>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send(q)}
            placeholder={`Ask as ${ROLE_LABEL[role].toLowerCase()}…`}
            className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-3"
          />
          {q.trim() ? (
            <button onClick={() => send(q)} aria-label="Send" className="grid size-11 cursor-pointer place-items-center rounded-full bg-spark text-[#1f0d06] active:scale-90">
              <ArrowUp className="size-5" strokeWidth={2.4} />
            </button>
          ) : (
            <button onClick={listen} aria-label="Speak" className={cx("grid size-11 cursor-pointer place-items-center rounded-full transition active:scale-90", listening ? "bg-gap text-white" : "bg-charge text-[#04120c]")}>
              <Mic className={cx("size-5", listening && "animate-pulse")} />
            </button>
          )}
        </div>
      </div>
    </Frame>
  );
}

const pct = (n?: number) => (n === undefined || Number.isNaN(n) ? "—" : `${Math.round(n * 10) / 10}`);

function Bars({ hist, tone }: { hist: Record<string, number>; tone: string }) {
  const entries = Object.entries(hist);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <div>
      <div className="flex h-14 items-end gap-[3px]">
        {entries.map(([k, v], i) => (
          <div key={k} title={`${k}: ${v}%`} className="m-fade-up flex-1 rounded-t-[3px]" style={{ height: `${Math.max(4, (v / max) * 100)}%`, background: tone, opacity: v ? 1 : 0.18, ["--d" as string]: i }} />
        ))}
      </div>
      <div className="num mt-1 flex justify-between text-[10px] text-fg-3">
        <span>{entries[0]?.[0].split("..")[0]}</span>
        <span>{entries.at(-1)?.[0].split("..")[1]}</span>
      </div>
    </div>
  );
}

function LiveCard({ live }: { live: Live }) {
  return (
    <section className="m-card m-fade-up mx-5 mt-4 p-4">
      <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-charge">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-charge opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-charge" />
        </span>
        Live from the BMS
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          ["Health", pct(live.soce), "%"],
          ["Capacity", pct(live.remainingAh), "Ah"],
          ["Cycles", live.cycles ?? "—", ""],
        ].map(([k, v, u]) => (
          <div key={k as string} className="rounded-2xl bg-ink-2 p-3">
            <div className="text-[11px] text-fg-3">{k}</div>
            <div className="num text-[20px] font-semibold leading-tight">
              {v}
              <span className="ml-0.5 text-[11px] font-normal text-fg-3">{u}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4">
        {live.socHist && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] text-fg-3"><BatteryFull className="size-3.5" /> Charge level</div>
            <Bars hist={live.socHist} tone="var(--color-charge)" />
          </div>
        )}
        {live.tempHist && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] text-fg-3"><Thermometer className="size-3.5" /> Temperature °C</div>
            <Bars hist={live.tempHist} tone="var(--color-review)" />
          </div>
        )}
      </div>
      {live.events.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-1.5">
          {live.events.slice(0, 3).map((e) => (
            <div key={e.at + e.event} className="flex items-center gap-2 rounded-xl bg-gap/10 px-3 py-2 text-[12.5px]">
              <TriangleExclamationPoint className="size-4 shrink-0 text-gap" />
              <span className="min-w-0 flex-1 truncate">{e.event}</span>
              <span className="num shrink-0 text-[11px] text-fg-3">{e.at.slice(0, 10)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
