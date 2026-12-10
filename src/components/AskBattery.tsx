"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles, X } from "lucide-react";
import { cx } from "./ui";

type Msg = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = ["What is still missing from this passport?", "What is this battery made of?", "How should it be handled and stored safely?", "What happens to it at end of life?"];

/** Button plus a side sheet where anyone can ask about this one battery. Answers come from the values passed in `context`. */
export function AskBattery({ name, viewerLabel, context, className }: { name: string; viewerLabel: string; context: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy]);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: question }];
    setMsgs(next);
    setQ("");
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/ai/passport", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ context, messages: next }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "The assistant couldn't answer right now.");
      setMsgs([...next, { role: "assistant", content: data.answer }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The assistant couldn't answer right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={cx("inline-flex h-10 items-center gap-2 rounded-lg bg-am-900 px-4 text-[13.5px] font-medium text-white shadow-[0_1px_2px_rgba(10,8,12,0.2)] transition-colors hover:bg-am-700 active:translate-y-px", className)}
      >
        <Sparkles className="size-4" strokeWidth={1.75} /> Ask about this battery
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Ask about this battery">
          <button className="absolute inset-0 bg-am-950/30" aria-label="Close" onClick={() => setOpen(false)} />
          <div className="relative flex h-full w-full flex-col bg-white shadow-xl sm:w-[440px] sm:border-l sm:border-am-200">
            <header className="flex items-start gap-3 border-b border-am-100 px-4 py-3">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-am-100 text-am-600">
                <Sparkles className="size-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[14.5px] font-semibold text-am-950">Ask about {name}</h2>
                <p className="text-[12px] text-am-500">Answers from this passport only · {viewerLabel} view</p>
              </div>
              <button onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg text-am-500 hover:bg-am-100" aria-label="Close">
                <X className="size-4" />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {msgs.length === 0 && (
                <div>
                  <p className="text-[13.5px] leading-relaxed text-am-600">Ask anything about this battery. I read its passport and tell you where each answer comes from.</p>
                  <div className="mt-3 flex flex-col items-start gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button key={s} onClick={() => ask(s)} className="rounded-full border border-am-200 bg-white px-3 py-1.5 text-left text-[13px] text-am-800 transition-colors hover:border-am-300 hover:bg-am-50">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={cx("flex", m.role === "user" && "justify-end")}>
                  <div className={cx("max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed", m.role === "user" ? "bg-am-900 text-white" : "bg-am-100 text-am-900")}>{m.content}</div>
                </div>
              ))}
              {busy && (
                <div className="flex">
                  <div className="shimmer h-9 w-32 rounded-2xl" aria-label="Thinking" />
                </div>
              )}
              {error && (
                <p role="alert" className="rounded-lg bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
                  {error}
                </p>
              )}
              <div ref={end} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ask(q);
              }}
              className="border-t border-am-100 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <div className="flex items-end gap-2 rounded-xl border border-am-200 bg-white p-1.5 focus-within:border-am-400 focus-within:ring-2 focus-within:ring-am-200">
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  autoFocus
                  aria-label="Your question"
                  placeholder="Ask about this battery…"
                  className="h-9 min-w-0 flex-1 bg-transparent px-2 text-[14px] outline-none placeholder:text-am-400"
                />
                <button disabled={!q.trim() || busy} className="grid size-9 shrink-0 place-items-center rounded-lg bg-am-900 text-white transition-colors hover:bg-am-700 disabled:opacity-30" aria-label="Send">
                  <ArrowUp className="size-4" />
                </button>
              </div>
              <p className="mt-2 text-[11.5px] text-am-500">AI can be wrong. Check important details in the source documents. Not legal advice.</p>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
