"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, FileText, GitCompare, ImageUp, CircleDashed, Zap, TriangleExclamationPoint } from "lucide-react";
import { FIELD_BY_KEY, type Category, type Scope } from "@/lib/fields";
import { EMPTY_SCOPE } from "@/lib/scope";
import { createPassportWith, type Passport } from "@/lib/store";
import { SAMPLE_DOCS, cellSummary, mergeDocs, passportCells, showValue, type ExtractDoc } from "@/lib/mobile";
import { extractDoc, fileToDoc, type DocFile } from "@/lib/ai/client";
import { ChargeBattery } from "./Battery";
import { PENDING_KEY } from "./Scan";
import { DEMO_FILES } from "@/lib/demo";
import { AiChip, Frame, Spark, Thinking, TopBar, cx } from "./ui";

type DocState = DocFile & { state: "reading" | "done" | "error"; result?: ExtractDoc; error?: string };

export function NewPassport() {
  const router = useRouter();
  const params = useSearchParams();
  const [docs, setDocs] = useState<DocState[]>([]);
  const [picked, setPicked] = useState<Record<string, number>>({}); // conflict key -> chosen index (0 = newest)
  const [name, setName] = useState("");
  const started = useRef(false);

  const presetScope: Scope = useMemo(() => {
    const c = params.get("category") as Category | null;
    return {
      ...EMPTY_SCOPE,
      category: c,
      energyKwh: params.get("kwh") ? Number(params.get("kwh")) : null,
      massKg: params.get("mass") ? Number(params.get("mass")) : null,
      sealed: params.get("sealed") ? params.get("sealed") === "1" : null,
    };
  }, [params]);

  async function run(files: DocFile[]) {
    setDocs((d) => [...d, ...files.map((f) => ({ ...f, state: "reading" as const }))]);
    await Promise.all(
      files.map(async (f) => {
        try {
          const result = await extractDoc(f);
          setDocs((d) => d.map((x) => (x.name === f.name ? { ...x, state: "done", result } : x)));
        } catch (e) {
          setDocs((d) => d.map((x) => (x.name === f.name ? { ...x, state: "error", error: e instanceof Error ? e.message : "Failed" } : x)));
        }
      })
    );
  }

  // Demo: load the label photo and the PDFs without any taps (missing files are skipped).
  useEffect(() => {
    if (started.current || params.get("from") !== "demo") return;
    started.current = true;
    void (async () => {
      const files = await Promise.all(
        DEMO_FILES.map(async (f) => {
          const r = await fetch(f.url).catch(() => null);
          return r?.ok ? fileToDoc(await r.blob(), f.name) : null;
        })
      );
      await run(files.filter((f): f is DocFile => f !== null));
    })();
  }, [params]);

  // Coming from the scanner with a photo
  useEffect(() => {
    if (started.current || params.get("from") !== "scan") return;
    started.current = true;
    try {
      const raw = sessionStorage.getItem(PENDING_KEY);
      sessionStorage.removeItem(PENDING_KEY);
      if (raw) void run(JSON.parse(raw) as DocFile[]);
    } catch {
      /* ignore */
    }
  }, [params]);

  async function useSamples() {
    const files = await Promise.all(
      SAMPLE_DOCS.map(async (s) => {
        const blob = await fetch(s.url).then((r) => r.blob());
        return fileToDoc(blob, s.name, true);
      })
    );
    await run(files);
  }

  async function pick(list: FileList | null) {
    if (!list?.length) return;
    await run(await Promise.all([...list].map((f) => fileToDoc(f, f.name))));
  }

  const merged = useMemo(() => mergeDocs(docs.filter((d) => d.result).map((d) => d.result!)), [docs]);
  const scope: Scope = { ...presetScope, ...Object.fromEntries(Object.entries(merged.scope).filter(([, v]) => v != null)) } as Scope;
  if (presetScope.category) scope.category = presetScope.category;

  // Apply the Detective choices
  const values = { ...merged.values };
  const sources = { ...merged.sources };
  const conflicts: Passport["conflicts"] = {};
  for (const [key, alts] of Object.entries(merged.conflicts)) {
    const choice = picked[key];
    if (choice === undefined) conflicts[key] = alts;
    else if (choice > 0) {
      values[key] = alts[choice - 1].value;
      sources[key] = alts[choice - 1].source;
    }
  }
  const draft = { scope, values, sources, conflicts, reviewed: {} } as Passport;
  const cells = passportCells(draft);
  const sum = cellSummary(cells);
  const reading = docs.some((d) => d.state === "reading");
  const done = docs.length > 0 && !reading;
  const suggestedName = (values.modelIdentifier as string) || "";

  function create() {
    const p = createPassportWith({
      name: name || suggestedName || "New battery",
      scope,
      values,
      sources,
      conflicts,
      reviewed: {},
    });
    navigator.vibrate?.([20, 40, 20]);
    router.push(`/m/passports/${p.id}`);
  }

  return (
    <Frame tabs={docs.length === 0}>
      <TopBar back="/m" title={docs.length ? "Claude fills the passport" : "New passport"} right={<AiChip />} />

      {docs.length === 0 ? (
        <div className="px-5 pt-4">
          <div className="m-fade-up grid justify-items-center gap-3 py-6 text-center">
            <div className="m-ai-glow grid size-24 place-items-center rounded-[32px] bg-ink-2">
              <Spark className="size-11 text-spark" spinning />
            </div>
            <h1 className="mt-2 text-[26px] font-semibold leading-tight">Show me your documents</h1>
            <p className="text-[14px] text-fg-2">Datasheet, safety data sheet, label photo.</p>
          </div>

          <div className="grid gap-3">
            <label className="m-tile m-pop flex cursor-pointer items-center gap-4 p-4" style={{ ["--d" as string]: 1 }}>
              <span className="grid size-14 place-items-center rounded-2xl bg-spark/15 text-spark">
                <Camera className="size-7" />
              </span>
              <span className="flex-1 text-[16px] font-semibold">Take a photo</span>
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => pick(e.target.files)} />
            </label>
            <label className="m-tile m-pop flex cursor-pointer items-center gap-4 p-4" style={{ ["--d" as string]: 2 }}>
              <span className="grid size-14 place-items-center rounded-2xl bg-ink-3 text-fg">
                <ImageUp className="size-7" />
              </span>
              <span className="flex-1 text-[16px] font-semibold">Upload PDF or photos</span>
              <input type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => pick(e.target.files)} />
            </label>
            <button onClick={useSamples} className="m-tile m-pop flex cursor-pointer items-center gap-4 p-4 text-left" style={{ ["--d" as string]: 3 }}>
              <span className="flex -space-x-3">
                {SAMPLE_DOCS.map((s, i) => (
                  <span key={s.name} className="grid size-11 place-items-center rounded-xl border border-edge-2 bg-ink-2" style={{ transform: `rotate(${(i - 1) * 8}deg)` }}>
                    <FileText className="size-5 text-fg-2" />
                  </span>
                ))}
              </span>
              <span className="flex-1">
                <span className="block text-[16px] font-semibold">Try 3 sample documents</span>
                <span className="text-[12.5px] text-fg-3">EV pack · 2 datasheet versions</span>
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="px-5 pb-36">
          {/* Live battery */}
          <section className="pt-2">
            <div className="flex items-end justify-between">
              <div className="num text-[64px] font-bold leading-[0.9] tracking-[-0.05em]">
                {sum.pct}
                <span className="ml-1 text-[24px] text-fg-2">%</span>
              </div>
              <div className="pb-1">{reading ? <Thinking /> : <span className="text-[13px] text-charge">● Done reading</span>}</div>
            </div>
            <div className="mt-4">
              <ChargeBattery key={docs.filter((d) => d.state === "done").length} cells={cells} />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Stat icon={<Check className="size-4" />} n={Object.keys(values).length} label="found" color="var(--color-charge)" />
              <Stat icon={<GitCompare className="size-4" />} n={Object.keys(conflicts).length} label="conflicts" color="var(--color-clash)" />
              <Stat icon={<CircleDashed className="size-4" />} n={sum.missing} label="gaps" color="var(--color-gap)" />
            </div>
          </section>

          {/* Documents */}
          <section className="mt-6 grid gap-2">
            {docs.map((d, i) => (
              <div key={d.name + i} className={cx("m-card m-fade-up flex items-center gap-3 p-3", d.state === "reading" && "m-ai-glow")} style={{ ["--d" as string]: i }}>
                {d.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.preview} alt="" className="size-11 rounded-xl object-cover" />
                ) : (
                  <span className="grid size-11 place-items-center rounded-xl bg-ink-2">
                    <FileText className="size-5 text-fg-2" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-medium">{d.result?.docTitle || d.name}</div>
                  <div className="num text-[11.5px] text-fg-3">
                    {d.state === "reading" ? "reading…" : d.state === "error" ? d.error : `${d.result?.fields.filter((f) => !f.key.startsWith("_")).length} values · ${d.result?.docDate || "no date"}`}
                  </div>
                </div>
                {d.state === "reading" ? (
                  <Spark className="size-5 text-spark" spinning />
                ) : d.state === "done" ? (
                  <span className="m-pop grid size-7 place-items-center rounded-full bg-charge/15 text-charge">
                    <Check className="size-4" strokeWidth={2.5} />
                  </span>
                ) : (
                  <TriangleExclamationPoint className="size-5 text-gap" />
                )}
              </div>
            ))}
          </section>

          {/* The Detective */}
          {Object.keys(merged.conflicts).length > 0 && (
            <section className="mt-7">
              <h2 className="mb-1 flex items-center gap-2 text-[19px] font-semibold">
                <GitCompare className="size-5 text-clash" /> The Detective
              </h2>
              <p className="mb-3 text-[13px] text-fg-3">Documents disagree. Tap the right one.</p>
              <div className="grid gap-3">
                {Object.entries(merged.conflicts).map(([key, alts]) => {
                  const f = FIELD_BY_KEY[key];
                  const options = [{ value: merged.values[key], source: merged.sources[key] }, ...alts];
                  const chosen = picked[key];
                  return (
                    <div key={key} className="m-card m-pop p-4">
                      <div className="mb-3 text-[14px] font-medium">{f?.label}</div>
                      <div className="grid grid-cols-2 gap-2">
                        {options.map((o, i) => (
                          <button
                            key={i}
                            onClick={() => setPicked((p) => ({ ...p, [key]: i }))}
                            className={cx(
                              "cursor-pointer rounded-2xl border p-3 text-left transition active:scale-95",
                              chosen === i ? "border-clash bg-clash/12" : "border-edge-2 bg-ink-2"
                            )}
                          >
                            <div className="num text-[24px] font-semibold leading-none">
                              {String(o.value)}
                              <span className="ml-1 text-[12px] text-fg-2">{f?.unit}</span>
                            </div>
                            <div className="mt-2 line-clamp-2 text-[11px] text-fg-3">{o.source}</div>
                            {i === 0 && <div className="mt-1.5 text-[10.5px] font-medium uppercase tracking-wider text-clash">newest</div>}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Found values preview */}
          {done && (
            <section className="mt-7">
              <h2 className="mb-3 flex items-center gap-2 text-[19px] font-semibold">
                <Spark className="size-4 text-spark" /> Found
              </h2>
              <div className="flex flex-wrap gap-2">
                {Object.entries(values)
                  .slice(0, 14)
                  .map(([k, v], i) => (
                    <span key={k} className="m-pop rounded-full border border-edge bg-ink-1 px-3 py-1.5 text-[12.5px]" style={{ ["--d" as string]: i }}>
                      <span className="text-fg-3">{FIELD_BY_KEY[k]?.label.split(" ").slice(0, 2).join(" ")}</span>{" "}
                      <b className="num font-medium">{showValue(FIELD_BY_KEY[k], v).slice(0, 22)}</b>
                    </span>
                  ))}
              </div>
            </section>
          )}
        </div>
      )}

      {done && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[440px] bg-gradient-to-t from-ink via-ink to-transparent px-5 pb-[max(env(safe-area-inset-bottom),18px)] pt-8">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={suggestedName || "Battery name"}
            className="mb-3 h-12 w-full rounded-2xl border border-edge bg-ink-1 px-4 text-[15px] outline-none placeholder:text-fg-3 focus:border-edge-2"
          />
          <button onClick={create} className="m-btn m-btn-charge w-full">
            <Zap /> Create passport
          </button>
        </div>
      )}
    </Frame>
  );
}

function Stat({ icon, n, label, color }: { icon: React.ReactNode; n: number; label: string; color: string }) {
  return (
    <div className="m-card flex flex-col items-start gap-1 rounded-2xl p-3">
      <span style={{ color }}>{icon}</span>
      <span className="num text-[22px] font-semibold leading-none">{n}</span>
      <span className="text-[11.5px] text-fg-3">{label}</span>
    </div>
  );
}
