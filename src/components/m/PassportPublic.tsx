"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Flame, Lock, Mic, Recycle, User, Wrench, QrCode, Zap, Gauge, Thermometer, Timer, BatteryFull, FlaskConical, Droplets } from "lucide-react";
import { FIELD_BY_KEY, isFilled } from "@/lib/fields";
import { CATEGORY_INFO } from "@/lib/scope";
import { usePassport } from "@/lib/store";
import { ROLE_ACCESS, ROLE_LABEL, ROLE_QUESTIONS, passportCells, cellSummary, showValue, type Role } from "@/lib/mobile";
import { askBattery } from "@/lib/ai/client";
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
  const p = usePassport(id);
  const [role, setRole] = useState<Role>("fire");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs]);

  if (!p) return <Frame><TopBar back="/m" /><Empty icon={<QrCode className="size-9" />} title="Passport not found" /></Frame>;

  const cells = passportCells(p);
  const s = cellSummary(cells);
  const can = (key: string) => FIELD_BY_KEY[key] && ROLE_ACCESS[role].includes(FIELD_BY_KEY[key].visibility);
  const agent = p.values.extinguishingAgent as string | undefined;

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
            <div className="font-tight text-[34px] font-bold leading-none">{agent ?? "Unknown"}</div>
          </div>
          {isFilled(p.values.hazardousSubstances) && <p className="mt-3 line-clamp-3 text-[13px] font-medium opacity-85">{String(p.values.hazardousSubstances)}</p>}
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
