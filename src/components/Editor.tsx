"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, FileUp, Paperclip, Sparkles, X, Eye, Send, FileText, Upload, Globe, Lock, ShieldCheck } from "lucide-react";
import { STEPS, isFilled, isRequired, readiness, STEP_OF_FIELD, VISIBILITY_HELP, VISIBILITY_LABEL, type Field, type Value, type Visibility } from "@/lib/fields";
import { CATEGORY_INFO } from "@/lib/scope";
import { SAMPLE_PREFILL } from "@/lib/samples";
import { extractDocuments, type Prefill } from "@/lib/api";
import { updatePassport, usePassport, useSyncState, type Passport } from "@/lib/store";
import { AiTag, Badge, Button, Card, Ring, Soon, VisibilityTag, cx } from "./ui";
import { Logo } from "./AppShell";

const NAV = [{ id: "source", title: "Upload documents" }, ...STEPS.map((s) => ({ id: s.id, title: s.title })), { id: "review", title: "Review & publish" }];

export function Editor({ id }: { id: string }) {
  const p = usePassport(id);
  if (!p)
    return (
      <div className="grid min-h-screen place-items-center text-center">
        <div>
          <p className="text-[15px] font-medium text-am-900">Passport not found</p>
          <Link href="/passports" className="mt-2 inline-block text-[13px] text-am-600 underline">
            Back to passports
          </Link>
        </div>
      </div>
    );
  return <EditorInner p={p} />;
}

function EditorInner({ p }: { p: Passport }) {
  const router = useRouter();
  const hasValues = Object.keys(p.values).length > 0;
  const [step, setStep] = useState<string>(hasValues ? "identity" : "source");
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const r = readiness(p.scope, p.values);
  const idx = NAV.findIndex((n) => n.id === step);

  const setValue = (key: string, v: Value) => {
    const sources = { ...p.sources };
    delete sources[key]; // edited by a person now
    updatePassport(p.id, { values: { ...p.values, [key]: v }, sources });
  };

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  useEffect(() => {
    if (!focusKey) return;
    const el = document.getElementById(`f-${focusKey}`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    (el as HTMLInputElement | null)?.focus?.();
    const t = setTimeout(() => setFocusKey(null), 50);
    return () => clearTimeout(t);
  }, [focusKey, step]);

  function goToField(key: string) {
    setStep(STEP_OF_FIELD[key]);
    setFocusKey(key);
  }

  function publish() {
    updatePassport(p.id, { status: "published" });
    router.push(`/passport/${p.id}?preview=1`); // shows the local copy until the server has it
  }

  return (
    <div className="min-h-screen bg-am-50">
      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-am-200 bg-white px-3 sm:gap-3 sm:px-4">
        <Link href="/passports" className="grid size-8 place-items-center rounded-lg text-am-500 hover:bg-am-100" aria-label="Close editor">
          <X className="size-4" />
        </Link>
        <span className="hidden h-5 w-px bg-am-200 sm:block" />
        <Logo className="hidden size-6 sm:block" />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13.5px] font-medium text-am-950">{p.name}</div>
          <div className="truncate text-[11.5px] text-am-500">
            {p.scope.category ? CATEGORY_INFO[p.scope.category].label : "Battery"} · {p.status === "published" ? "Published" : "Draft"}<span className="hidden sm:inline"> · <SyncLabel /></span>
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2 sm:flex">
            <Ring pct={r.pct} size={28} />
            <span className="text-[12.5px] text-am-600 tabular-nums">
              {r.done}/{r.total} required
            </span>
          </div>
          <Link href={`/passport/${p.id}?preview=1`} aria-label="Preview" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-am-200 px-2.5 text-[13px] text-am-800 hover:bg-am-50 sm:h-8 sm:px-3">
            <Eye className="size-3.5" /> <span className="hidden sm:inline">Preview</span>
          </Link>
          <Button onClick={publish} disabled={r.missing.length > 0} title={r.missing.length ? `${r.missing.length} required fields left` : "Publish passport"}>
            <Send className="size-3.5" /> Publish
          </Button>
        </div>
      </header>

      <MobileSteps p={p} step={step} setStep={setStep} />
      <div className="mx-auto flex max-w-[1180px] gap-10 px-4 py-6 sm:px-6 sm:py-10">
        {/* Step rail */}
        <nav className="sticky top-24 hidden h-fit w-[220px] shrink-0 lg:block" aria-label="Passport sections">
          <ol className="space-y-0.5">
            {NAV.map((n, i) => {
              const s = STEPS.find((x) => x.id === n.id);
              const req = s ? s.fields.filter((f) => isRequired(f, p.scope, p.values)) : [];
              const done = req.filter((f) => isFilled(p.values[f.key])).length;
              const complete = s ? done === req.length : n.id === "source" ? hasValues : r.missing.length === 0;
              const active = n.id === step;
              return (
                <li key={n.id}>
                  <button
                    onClick={() => setStep(n.id)}
                    className={cx(
                      "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13.5px] transition-colors",
                      active ? "bg-white font-medium text-am-950 shadow-sm ring-1 ring-am-200" : "text-am-600 hover:bg-am-100"
                    )}
                  >
                    <span
                      className={cx(
                        "grid size-5 shrink-0 place-items-center rounded-full text-[10.5px] tabular-nums",
                        complete ? "bg-am-900 text-white" : active ? "bg-am-200 text-am-800" : "bg-am-100 text-am-500"
                      )}
                    >
                      {complete ? <Check className="size-3" strokeWidth={2.5} /> : i + 1}
                    </span>
                    <span className="flex-1">{n.title}</span>
                    {s && <span className="text-[11.5px] text-am-500 tabular-nums">{done}/{req.length}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="mt-6 rounded-lg border border-am-200 bg-white p-3 text-[12px] leading-relaxed text-am-500">
            <div className="mb-1.5 font-medium text-am-700">Who sees what</div>
            {(["public", "legitimate", "authority"] as Visibility[]).map((v) => (
              <div key={v} className="mt-1 flex gap-1.5">
                <VisibilityTag v={v} compact />
                <span>
                  <span className="text-am-700">{VISIBILITY_LABEL[v]}</span>: {VISIBILITY_HELP[v]}
                </span>
              </div>
            ))}
          </div>
        </nav>

        {/* Content */}
        <div className="min-w-0 flex-1 pb-24">
          {step === "source" && <SourceStep p={p} onDone={() => setStep("identity")} />}
          {STEPS.map(
            (s) =>
              s.id === step && (
                <section key={s.id}>
                  <div className="mb-6">
                    <div className="text-[12px] font-medium text-am-500">
                      Step {idx + 1} of {NAV.length}
                    </div>
                    <h1 className="mt-1 text-[22px] font-semibold text-am-950 sm:text-[26px]">{s.title}</h1>
                    <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-am-600">{s.lede}</p>
                  </div>
                  <Card className="grid grid-cols-2 gap-x-5 gap-y-5 p-4 sm:gap-y-6 sm:p-6">
                    {s.fields
                      .filter((f) => f.requirement !== "conditional" || isRequired(f, p.scope, p.values))
                      .map((f) => (
                        <FieldInput key={f.key} f={f} value={p.values[f.key]} source={p.sources[f.key]} onChange={(v) => setValue(f.key, v)} />
                      ))}
                  </Card>
                </section>
              )
          )}
          {step === "review" && <ReviewStep p={p} onFix={goToField} onPublish={publish} />}
        </div>
      </div>

      {/* Bottom bar */}
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-am-200 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-2 px-3 sm:px-6">
          <Button variant="ghost" onClick={() => setStep(NAV[Math.max(0, idx - 1)].id)} disabled={idx === 0}>
            <ArrowLeft className="size-3.5" /> Back
          </Button>
          <span className="min-w-0 truncate text-center text-[12px] text-am-500 sm:text-[12.5px]">
            {r.missing.length ? `${r.missing.length} required ${r.missing.length === 1 ? "field" : "fields"} left` : "All required fields filled"}
          </span>
          {idx < NAV.length - 1 ? (
            <Button onClick={() => setStep(NAV[idx + 1].id)}>
              Continue <ArrowRight className="size-3.5" />
            </Button>
          ) : (
            <Button onClick={publish} disabled={r.missing.length > 0}>
              <Send className="size-3.5" /> Publish passport
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

/* ---------------------------------------------------------------- Source */

const SYNC_TEXT = { idle: "Saved in this browser", syncing: "Saving…", saved: "Saved to the database", offline: "Database offline, saved in this browser" };

function SyncLabel() {
  const s = useSyncState();
  return <span className={s === "offline" ? "text-warn" : undefined}>{SYNC_TEXT[s]}</span>;
}

const EXTRACT_LINES = ["Reading manufacturer details", "Finding voltages and capacity", "Matching chemistry and materials", "Checking safety data sheet", "Mapping values to passport fields"];

function SourceStep({ p, onDone }: { p: Passport; onDone: () => void }) {
  const [phase, setPhase] = useState<"idle" | "reading" | "done">(Object.keys(p.sources).length ? "done" : "idle");
  const [files, setFiles] = useState<string[]>([]);
  const [line, setLine] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const filled = Object.keys(p.sources).length;

  /** Fill only empty fields, so values the user typed are never overwritten. */
  function apply(found: Prefill) {
    const values = { ...p.values };
    const sources = { ...p.sources };
    let added = 0;
    for (const [k, v] of Object.entries(found.values)) {
      if (!isFilled(values[k])) {
        values[k] = v;
        sources[k] = found.sources[k] ?? "Datasheet";
        added += 1;
      }
    }
    updatePassport(p.id, { values, sources });
    return added;
  }

  /** Real files go to the passport API; the sample button uses the mock prefill. */
  function run(names: string[], real?: File[]) {
    setFiles(names);
    setPhase("reading");
    setLine(0);
    setError(null);
    const found: Promise<Prefill> = real
      ? extractDocuments(real)
      : Promise.resolve({ values: SAMPLE_PREFILL.values, sources: SAMPLE_PREFILL.sources, method: "sample" });
    let i = 0;
    const shown = new Promise<void>((resolve) => {
      const t = setInterval(() => {
        i += 1;
        setLine(Math.min(i, EXTRACT_LINES.length - 1));
        if (i >= EXTRACT_LINES.length) {
          clearInterval(t);
          resolve();
        }
      }, 420);
    });
    Promise.all([found, shown]).then(
      ([f]) => {
        setLine(EXTRACT_LINES.length);
        setMethod(f.method);
        setAdded(apply(f));
        setPhase("done");
      },
      (e: Error) => {
        setError(e.message.includes("Failed to fetch") || e.message.includes("Internal") ? "The passport API is not running. Start it on port 8000 and try again." : e.message);
        setPhase("idle");
      },
    );
  }

  return (
    <section>
      <div className="mb-6">
        <div className="text-[12px] font-medium text-am-500">Step 1 of {NAV.length}</div>
        <h1 className="mt-1 text-[26px] font-semibold text-am-950">Start from your documents</h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-am-600">
          Upload the datasheet, safety data sheet or declaration of conformity. We read them and prefill the passport. You check every value before anything is published.
        </p>
      </div>

      {phase === "idle" && (
        <Card className="p-2">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const real = Array.from(e.dataTransfer.files);
              if (real.length) run(real.map((f) => f.name), real);
            }}
            className="grid place-items-center rounded-lg border border-dashed border-am-300 bg-am-50 px-6 py-14 text-center"
          >
            <span className="grid size-10 place-items-center rounded-full bg-white text-am-600 shadow-sm ring-1 ring-am-200">
              <FileUp className="size-[18px]" strokeWidth={1.75} />
            </span>
            <p className="mt-4 text-[14.5px] font-medium text-am-900">Drop PDFs here</p>
            <p className="mt-1 text-[12.5px] text-am-500">Datasheet, safety data sheet, declaration of conformity</p>
            {error && <p className="mt-3 rounded-md bg-bad-soft px-3 py-1.5 text-[12.5px] text-bad">{error}</p>}
            <div className="mt-5 flex gap-2">
              <Button variant="secondary" onClick={() => input.current?.click()}>
                <Upload className="size-3.5" /> Choose files
              </Button>
              <Button onClick={() => run(["PP-36V-500_datasheet.pdf", "PP-36V-500_SDS.pdf", "PP-36V-500_DoC.pdf"])}>
                <Sparkles className="size-3.5" /> Use sample datasheet
              </Button>
            </div>
            <input
              ref={input}
              type="file"
              multiple
              accept=".pdf"
              className="hidden"
              onChange={(e) => {
                const real = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (real.length) run(real.map((f) => f.name), real);
              }}
            />
          </div>
          <div className="flex items-center justify-between px-3 py-3 text-[12.5px] text-am-500">
            <span>Your files are read by the passport API and not stored. The sample datasheet stays in this browser.</span>
            <button onClick={onDone} className="text-am-700 underline-offset-2 hover:underline">
              Skip and fill manually
            </button>
          </div>
        </Card>
      )}

      {phase === "reading" && (
        <Card className="p-6">
          <div className="flex flex-wrap gap-2">
            {files.map((f) => (
              <span key={f} className="inline-flex items-center gap-1.5 rounded-md border border-am-200 bg-am-50 px-2 py-1 text-[12.5px] text-am-700">
                <FileText className="size-3.5 text-am-400" /> {f}
              </span>
            ))}
          </div>
          <ul className="mt-6 space-y-3">
            {EXTRACT_LINES.map((l, i) => (
              <li key={l} className="flex items-center gap-3 text-[13.5px]">
                <span className={cx("grid size-5 place-items-center rounded-full", i < line ? "bg-am-900 text-white" : "bg-am-100")}>
                  {i < line ? <Check className="size-3" strokeWidth={2.5} /> : <span className={cx("size-1.5 rounded-full", i === line ? "bg-am-500" : "bg-am-300")} />}
                </span>
                <span className={i <= line ? "text-am-900" : "text-am-400"}>{l}</span>
                {i === line && <span className="shimmer h-2 w-40 rounded-full" />}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {phase === "done" && (
        <Card className="p-6">
          <div className="flex items-start gap-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-am-900 text-white">
              <Sparkles className="size-[18px]" strokeWidth={1.75} />
            </span>
            <div className="flex-1">
              <h2 className="text-[17px] font-semibold text-am-950">
                {added ?? filled} fields prefilled from your documents
              </h2>
              {method && method !== "sample" && (
                <p className="mt-0.5 text-[12px] text-am-500">{method === "llm" ? "Read with Claude" : "Read with the rule extractor (no AI key set)"}</p>
              )}
              <p className="mt-1 text-[13.5px] leading-relaxed text-am-600">
                Each value shows where it came from. Check them in the next steps; anything you edit becomes your own value. Documents like test reports and the dismantling
                manual can&apos;t be read from a datasheet, so they stay open.
              </p>
              <div className="mt-4 flex gap-2">
                <Button onClick={onDone}>
                  Review values <ArrowRight className="size-3.5" />
                </Button>
                <Button variant="ghost" onClick={() => setPhase("idle")}>
                  <Paperclip className="size-3.5" /> Add more documents
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- Fields */

const inputCls =
  "h-10 w-full rounded-lg border border-am-200 bg-white px-3 text-[14px] text-am-950 outline-none transition-colors placeholder:text-am-300 focus:border-am-500 focus:ring-2 focus:ring-am-200 disabled:bg-am-50 disabled:text-am-500";

function FieldInput({ f, value, source, onChange }: { f: Field; value: Value; source?: string; onChange: (v: Value) => void }) {
  const later = f.requirement === "later";
  const id = `f-${f.key}`;
  const str = typeof value === "string" ? value : "";

  let control;
  switch (f.type) {
    case "textarea":
      control = <textarea id={id} rows={3} value={str} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, "h-auto py-2.5 leading-relaxed")} />;
      break;
    case "select":
      control = (
        <select id={id} value={str} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, "appearance-none bg-[length:12px] pr-8")}>
          <option value="">Select…</option>
          {f.options!.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
      break;
    case "multiselect": {
      const arr = Array.isArray(value) ? value : [];
      control = (
        <div id={id} className="flex flex-wrap gap-1.5">
          {f.options!.map((o) => {
            const on = arr.includes(o);
            return (
              <button
                key={o}
                type="button"
                onClick={() => onChange(on ? arr.filter((x) => x !== o) : [...arr, o])}
                className={cx("h-8 rounded-full border px-3 text-[13px] transition-colors", on ? "border-am-800 bg-am-900 text-white" : "border-am-200 bg-white text-am-700 hover:border-am-300")}
              >
                {o}
              </button>
            );
          })}
        </div>
      );
      break;
    }
    case "boolean":
      control = (
        <label className="flex h-10 cursor-pointer items-center gap-2.5 text-[14px] text-am-800">
          <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-am-900" />
          Yes
        </label>
      );
      break;
    case "file":
      control = str ? (
        <div className="flex h-10 items-center justify-between rounded-lg border border-am-200 bg-am-50 px-3 text-[13.5px]">
          <span className="flex items-center gap-2 truncate text-am-800">
            <FileText className="size-4 text-am-400" /> {str}
          </span>
          <button onClick={() => onChange("")} className="text-[12.5px] text-am-500 hover:text-am-900">
            Remove
          </button>
        </div>
      ) : (
        <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-am-300 px-3 text-[13.5px] text-am-500 hover:border-am-400 hover:bg-am-50">
          <Upload className="size-4" /> Upload PDF
          <input id={id} type="file" accept=".pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && onChange(e.target.files[0].name)} />
        </label>
      );
      break;
    default:
      control = (
        <div className="relative">
          <input
            id={id}
            type={f.type === "number" ? "number" : f.type === "month" ? "month" : "text"}
            inputMode={f.type === "number" ? "decimal" : undefined}
            value={str}
            placeholder={f.placeholder}
            disabled={later}
            onChange={(e) => onChange(e.target.value)}
            className={cx(inputCls, f.unit && "pr-16")}
          />
          {f.unit && <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-[12.5px] text-am-500">{f.unit}</span>}
        </div>
      );
  }

  return (
    <div className={cx(f.half ? "col-span-2 sm:col-span-1" : "col-span-2", later && "opacity-60")}>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <label htmlFor={id} className="text-[13px] font-medium text-am-800">
          {f.label}
          {f.requirement === "optional" && <span className="ml-1 font-normal text-am-400">(optional)</span>}
        </label>
        {later && <Badge>Due later</Badge>}
        <span className="ml-auto flex items-center gap-2">
          {source && <AiTag source={source} />}
          <VisibilityTag v={f.visibility} />
        </span>
      </div>
      {control}
      {(f.hint || f.note) && <p className="mt-1.5 text-[12px] leading-relaxed text-am-500">{f.note ?? f.hint}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- Review */

function ReviewStep({ p, onFix, onPublish }: { p: Passport; onFix: (k: string) => void; onPublish: () => void }) {
  const r = readiness(p.scope, p.values);
  const aiUnchecked = Object.keys(p.sources).length;
  const byVis = useMemo(() => {
    const req = STEPS.flatMap((s) => s.fields).filter((f) => isRequired(f, p.scope, p.values));
    return (["public", "legitimate", "authority"] as Visibility[]).map((v) => ({ v, n: req.filter((f) => f.visibility === v).length }));
  }, [p.scope, p.values]);

  return (
    <section>
      <div className="mb-6">
        <div className="text-[12px] font-medium text-am-500">
          Step {NAV.length} of {NAV.length}
        </div>
        <h1 className="mt-1 text-[26px] font-semibold text-am-950">Review & publish</h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-am-600">
          A passport can only be published when every field required by 18 February 2027 is filled. Fields due later are not counted.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <Card className="flex flex-col items-center p-6 text-center">
          <div className="relative">
            <Ring pct={r.pct} size={120} />
            <span className="absolute inset-0 grid place-items-center font-display text-[26px] font-semibold text-am-950">{r.pct}%</span>
          </div>
          <p className="mt-4 text-[14px] font-medium text-am-900">
            {r.done} of {r.total} required fields
          </p>
          <p className="mt-1 text-[12.5px] text-am-500">{aiUnchecked ? `${aiUnchecked} values still come straight from AI` : "All values confirmed by you"}</p>
          <Button className="mt-5 w-full" onClick={onPublish} disabled={r.missing.length > 0}>
            <Send className="size-3.5" /> Publish passport
          </Button>
        </Card>

        <Card className="p-0">
          <div className="flex items-center justify-between border-b border-am-100 px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-am-950">{r.missing.length ? "Gaps to close" : "No gaps"}</h2>
            {r.missing.length > 0 && <Badge tone="warn">{r.missing.length} open</Badge>}
          </div>
          {r.missing.length === 0 ? (
            <p className="px-5 py-6 text-[13.5px] text-am-600">Everything required is in place. You can publish.</p>
          ) : (
            <ul className="divide-y divide-am-100">
              {r.missing.map((f) => (
                <li key={f.key} className="flex items-center gap-3 px-5 py-3">
                  <span className="size-1.5 shrink-0 rounded-full bg-warn" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium text-am-900">{f.label}</div>
                    <div className="text-[12px] text-am-500">
                      {STEPS.find((s) => s.id === STEP_OF_FIELD[f.key])?.title} · {VISIBILITY_LABEL[f.visibility]}
                    </div>
                  </div>
                  <button className="hidden items-center gap-1.5 text-[12.5px] text-am-500 sm:inline-flex" title="Ask your supplier or test lab for this value (planned)" disabled>
                    Request from supplier <Soon />
                  </button>
                  <Button variant="secondary" onClick={() => onFix(f.key)}>
                    Fill in
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4 p-5">
        <h2 className="text-[15px] font-semibold text-am-950">What each audience will see</h2>
        <p className="mt-1 text-[13px] text-am-500">One QR code, three views. Access levels follow Article 77(2) and Annex XIII.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {byVis.map(({ v, n }) => {
            const Icon = v === "public" ? Globe : v === "legitimate" ? Lock : ShieldCheck;
            return (
              <div key={v} className="rounded-lg border border-am-200 p-4">
                <Icon className="size-4 text-am-500" strokeWidth={1.75} />
                <div className="mt-3 font-display text-[22px] font-semibold text-am-950">{n}</div>
                <div className="text-[13px] font-medium text-am-800">{VISIBILITY_LABEL[v]}</div>
                <div className="mt-1 text-[12px] leading-relaxed text-am-500">{VISIBILITY_HELP[v]}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </section>
  );
}


/** Step rail is hidden below lg, so small screens get a scrollable row of steps. */
function MobileSteps({ p, step, setStep }: { p: Passport; step: string; setStep: (id: (typeof NAV)[number]["id"]) => void }) {
  return (
    <nav aria-label="Passport sections" className="sticky top-14 z-20 flex gap-1 overflow-x-auto border-b border-am-200 bg-am-50/95 px-3 py-2 backdrop-blur lg:hidden">
      {NAV.map((n, i) => {
        const s = STEPS.find((x) => x.id === n.id);
        const req = s ? s.fields.filter((f) => isRequired(f, p.scope, p.values)) : [];
        const complete = s ? req.every((f) => isFilled(p.values[f.key])) : false;
        const active = n.id === step;
        return (
          <button
            key={n.id}
            onClick={() => setStep(n.id)}
            aria-current={active ? "step" : undefined}
            className={cx(
              "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition-colors",
              active ? "border-am-800 bg-am-900 text-white" : "border-am-200 bg-white text-am-700"
            )}
          >
            {complete && !active ? <Check className="size-3 text-ok" strokeWidth={2.5} /> : <span className="tabular-nums opacity-60">{i + 1}</span>}
            {n.title}
          </button>
        );
      })}
    </nav>
  );
}
