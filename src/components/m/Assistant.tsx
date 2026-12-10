"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronRight } from "lucide-react";
import { askAssistant, type AssistantPassport } from "@/lib/ai/client";
import { cellSummary, passportCells } from "@/lib/mobile";
import { daysUntilDeadline } from "@/lib/scope";
import type { Passport } from "@/lib/store";
import { Sheet, Spark, cx } from "./ui";

type Msg = { who: "me" | "ai"; text: string };

const SUGGESTIONS = ["Which passport is closest to ready?", "What's still missing for the e-bike?", "Does a 1.5 kWh power station need one?", "Who must fill in the passport?"];

function summary(p: Passport): AssistantPassport {
  const cells = passportCells(p);
  const s = cellSummary(cells);
  return {
    id: p.id,
    name: p.name,
    category: p.scope.category,
    status: p.status,
    readyPct: s.pct,
    gaps: cells.filter((c) => c.status === "missing").map((c) => c.label),
    toReview: s.draft,
    conflicts: cells.filter((c) => c.status === "conflict").map((c) => c.label),
  };
}

/** The ask bar on Home. Tapping it opens a chat about all your passports. */
export function AskBar({ passports }: { passports: Passport[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="m-ai-glow m-fade-up flex h-14 w-full cursor-pointer items-center gap-3 rounded-full bg-ink-1 pl-5 pr-2 text-left active:scale-[.98]"
      >
        <Spark className="size-5 shrink-0 text-spark" />
        <span className="min-w-0 flex-1 truncate text-[15px] text-fg-3">Ask about your batteries…</span>
        <span className="grid size-10 place-items-center rounded-full bg-spark text-[#1f0d06]">
          <ArrowUp className="size-5" strokeWidth={2.4} />
        </span>
      </button>
      {open && <AskSheet passports={passports} onClose={() => setOpen(false)} />}
    </>
  );
}

function AskSheet({ passports, onClose }: { passports: Passport[]; onClose: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    setBusy(true);
    const history = msgs;
    setMsgs((m) => [...m, { who: "me", text: question }, { who: "ai", text: "" }]);
    try {
      await askAssistant({ question, history, passports: passports.map(summary), daysLeft: daysUntilDeadline() }, (full) =>
        setMsgs((m) => [...m.slice(0, -1), { who: "ai", text: full }])
      );
    } catch (e) {
      setMsgs((m) => [...m.slice(0, -1), { who: "ai", text: e instanceof Error ? e.message : "Something went wrong." }]);
    }
    setBusy(false);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Spark className="size-5 text-spark" /> Ask Claude
        </span>
      }
    >
      <div className="grid min-h-[38dvh] content-start gap-3 pb-2">
        {msgs.length === 0 && (
          <div className="grid gap-2">
            <p className="text-[13px] text-fg-3">Your {passports.length} passports and the EU battery rules.</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((x, i) => (
                <button
                  key={x}
                  onClick={() => send(x)}
                  className="m-pop cursor-pointer rounded-full border border-spark/30 bg-spark/10 px-3.5 py-2 text-left text-[13px] text-[#f0a387] active:scale-95"
                  style={{ ["--d" as string]: i }}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) =>
          m.who === "me" ? (
            <div key={i} className="m-fade-up ml-auto max-w-[85%] rounded-[20px] rounded-br-md bg-volt px-4 py-2.5 text-[14.5px] text-white">
              {m.text}
            </div>
          ) : (
            <div key={i} className="m-fade-up grid gap-2">
              <div className="flex gap-2.5">
                <Spark className={cx("mt-1 size-4 shrink-0 text-spark", !m.text && "m-spark-spin")} />
                <div className="min-w-0 text-[15px] leading-relaxed">
                  {m.text || (
                    <span className="m-dots">
                      <span />
                      <span />
                      <span />
                    </span>
                  )}
                </div>
              </div>
              {/* Jump to the passports the answer talks about */}
              {m.text && !(busy && i === msgs.length - 1) && (
                <div className="flex flex-wrap gap-1.5 pl-6">
                  {passports
                    .filter((p, j, all) => m.text.includes(p.name) && all.findIndex((x) => x.name === p.name) === j)
                    .map((p) => (
                      <Link key={p.id} href={`/m/passports/${p.id}`} className="flex items-center gap-1 rounded-full bg-ink-2 px-3 py-1.5 text-[12.5px] text-fg-2 active:scale-95">
                        {p.name} <ChevronRight className="size-3.5" />
                      </Link>
                    ))}
                </div>
              )}
            </div>
          )
        )}
        <div ref={end} />
      </div>

      <div className={cx("sticky bottom-0 mt-2 flex items-center gap-2 rounded-full border bg-ink-2 py-1.5 pl-5 pr-1.5", busy ? "m-ai-glow border-transparent" : "border-edge")}>
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send(q)}
          placeholder="Ask anything…"
          className="h-10 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-fg-3"
        />
        <button onClick={() => send(q)} disabled={!q.trim() || busy} aria-label="Send" className="grid size-10 cursor-pointer place-items-center rounded-full bg-spark text-[#1f0d06] transition active:scale-90 disabled:opacity-40">
          <ArrowUp className="size-5" strokeWidth={2.4} />
        </button>
      </div>
    </Sheet>
  );
}
