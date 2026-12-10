"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge, Card, PageHeader, Progress, cx } from "@/components/ui";

// Rule-based consistency checks (api/consistency.py) scored on BatteryPass-12K,
// served by the passport API: /bp12k/summary and /bp12k/passports.

type Issue = { type: string; severity: "error" | "warning"; field: string; message: string };
type Score = { n: number; accuracy: number; macro_f1: number; false_alarms: number; missed: number };
type Split = { score: Score; caught_per_type: Record<string, { caught: number; planted: number }>; conformant_with_physics_warnings: number };
type Summary = { about: string; splits: Record<string, Split> };
type Row = {
  id: string;
  split: string;
  pilot: string;
  producer: string;
  chemistry: string;
  energy_kwh: number | null;
  conformant: boolean;
  planted_types: string[];
  checker_says_conformant: boolean;
  agrees_with_label: boolean;
  issues: Issue[];
};
type Page = { total: number; items: Row[] };

const TYPE_LABEL: Record<string, string> = {
  conflicting_dates: "Conflicting dates",
  invalid_codes: "Invalid codes",
  linked_values: "Values that must agree",
  physical_vs_traced: "Physical vs traced amounts",
  unrealistic_data: "Unrealistic values",
  wrong_array_length: "Wrong number of values",
};

const RESULTS = [
  { id: "", label: "All" },
  { id: "false_alarm", label: "False alarms" },
  { id: "missed", label: "Missed" },
  { id: "agree", label: "Agrees with label" },
];
const LABELS = [
  { id: "", label: "Any label" },
  { id: "conformant", label: "Conformant" },
  { id: "nonconformant", label: "Nonconformant" },
];
const PAGE = 25;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(res.status === 404 ? "not_loaded" : `HTTP ${res.status}`);
  return res.json();
}

export default function ConsistencyPage() {
  const [summary, setSummary] = useState<Summary | "error" | "not_loaded" | null>(null);
  useEffect(() => {
    getJson<Summary>("/api/bp12k/summary").then(setSummary, (e: Error) => setSummary(e.message === "not_loaded" ? "not_loaded" : "error"));
  }, []);

  const [split, setSplit] = useState("validation");
  const [result, setResult] = useState("");
  const [label, setLabel] = useState("");
  const [shown, setShown] = useState(PAGE);
  const query = new URLSearchParams({ split, limit: String(shown), ...(result && { result }), ...(label && { label }) }).toString();
  const [page, setPage] = useState<{ query: string; data: Page | null }>({ query: "", data: null });
  useEffect(() => {
    let live = true;
    getJson<Page>(`/api/bp12k/passports?${query}`).then(
      (data) => live && setPage({ query, data }),
      () => live && setPage({ query, data: null }),
    );
    return () => {
      live = false;
    };
  }, [query]);
  const loading = page.query !== query;
  const [open, setOpen] = useState<string | null>(null);

  const filter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setShown(PAGE);
  };

  return (
    <>
      <PageHeader eyebrow="Data quality" title="Consistency checks">
        Rules that look for contradictions inside a passport, such as voltages out of order or more material traced than the battery contains. Tested on BatteryPass-12K,
        a public set of 12,000 synthetic battery passports, each labelled conformant or not.
      </PageHeader>

      {summary === "not_loaded" && (
        <Card className="p-6 text-[13.5px] text-am-700">
          The dataset is not loaded yet. Run <code className="rounded bg-am-100 px-1.5 py-0.5 font-mono text-[12.5px]">python scripts/import_batterypass12k.py</code> and reload.
        </Card>
      )}
      {summary === "error" && <Card className="p-6 text-[13.5px] text-bad">The passport API is not reachable. Start it on port 8000.</Card>}

      {summary && typeof summary === "object" && (
        <>
          <div className="mb-4 flex items-center gap-2">
            {Object.keys(summary.splits).map((s) => (
              <button
                key={s}
                onClick={() => filter(setSplit)(s)}
                className={cx("h-8 rounded-full border px-3 text-[13px]", split === s ? "border-am-800 bg-am-900 text-white" : "border-am-200 bg-white text-am-700 hover:border-am-300")}
              >
                {s === "training" ? "Training set" : s === "validation" ? "Validation set" : s}
              </button>
            ))}
          </div>
          {summary.splits[split] && <SplitSummary s={summary.splits[split]} />}
        </>
      )}

      {summary && typeof summary === "object" && (
        <>
          <div className="mb-3 mt-8 flex flex-wrap items-center gap-2">
            <h2 className="mr-2 text-[15px] font-semibold text-am-950">Passports</h2>
            <Select value={result} options={RESULTS} onChange={filter(setResult)} />
            <Select value={label} options={LABELS} onChange={filter(setLabel)} />
            <span className="ml-auto text-[12.5px] text-am-500">{page.data ? `${page.data.total.toLocaleString("en")} passports` : ""}</span>
          </div>
          <Card className={cx("overflow-hidden transition-opacity", loading && "opacity-60")}>
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-am-100 text-[11.5px] text-am-500">
                  <th className="w-8 px-3 py-2.5" />
                  <th className="px-3 py-2.5 font-medium">Passport</th>
                  <th className="px-3 py-2.5 font-medium">Producer</th>
                  <th className="px-3 py-2.5 font-medium">Dataset label</th>
                  <th className="px-3 py-2.5 font-medium">Checks found</th>
                  <th className="px-3 py-2.5 font-medium">First problem</th>
                </tr>
              </thead>
              <tbody>
                {page.data?.items.map((r) => {
                  const errors = r.issues.filter((i) => i.severity === "error");
                  const isOpen = open === r.id;
                  return (
                    <RowView key={r.id} r={r} errors={errors} isOpen={isOpen} onToggle={() => setOpen(isOpen ? null : r.id)} />
                  );
                })}
              </tbody>
            </table>
          </Card>
          {page.data && page.data.items.length < page.data.total && (
            <button onClick={() => setShown(shown + PAGE)} className="mt-3 text-[13px] text-am-700 underline-offset-2 hover:underline">
              Show {Math.min(PAGE, page.data.total - page.data.items.length)} more
            </button>
          )}
          <p className="mt-6 text-[12px] leading-relaxed text-am-500">
            {summary.about} Not legal advice: the checks find contradictions, they don&apos;t certify compliance.
          </p>
        </>
      )}
    </>
  );
}

function SplitSummary({ s }: { s: Split }) {
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
      <Card className="p-5">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-am-200 bg-am-200">
          <Kpi k="Passports" v={s.score.n.toLocaleString("en")} />
          <Kpi k="Macro F1" v={s.score.macro_f1.toFixed(3)} />
          <Kpi k="False alarms" v={String(s.score.false_alarms)} hint="labelled conformant, flagged" />
          <Kpi k="Missed" v={String(s.score.missed)} hint="labelled nonconformant, not flagged" />
        </dl>
        <p className="mt-4 text-[12.5px] leading-relaxed text-am-500">
          Accuracy {pct(s.score.accuracy)}. The best AI model in the paper reached F1 0.98 on the validation set and 0.71 on the unpublished test set. Rules give the same
          answer every time and can&apos;t be talked out of it by text hidden in a document.
        </p>
        <p className="mt-2 text-[12.5px] leading-relaxed text-am-500">
          {s.conformant_with_physics_warnings.toLocaleString("en")} conformant passports also get a warning: their energy doesn&apos;t match mass × energy density or capacity ×
          voltage. The dataset doesn&apos;t count that as an error, so it doesn&apos;t affect the score.
        </p>
      </Card>
      <Card className="p-5">
        <h3 className="mb-3 text-[13.5px] font-semibold text-am-950">Errors caught, by type</h3>
        <ul className="space-y-3">
          {Object.entries(s.caught_per_type).map(([t, c]) => (
            <li key={t} className="grid grid-cols-[180px_1fr_90px] items-center gap-3 text-[13px]">
              <span className="text-am-700">{TYPE_LABEL[t] ?? t}</span>
              <Progress pct={Math.round((c.caught / c.planted) * 100)} />
              <span className="text-right tabular-nums text-am-600">
                {c.caught} / {c.planted}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function RowView({ r, errors, isOpen, onToggle }: { r: Row; errors: Issue[]; isOpen: boolean; onToggle: () => void }) {
  const first = errors[0] ?? r.issues[0];
  return (
    <>
      <tr onClick={onToggle} className="cursor-pointer border-b border-am-100 last:border-0 hover:bg-am-50">
        <td className="px-3 py-2.5 text-am-400">{isOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}</td>
        <td className="px-3 py-2.5">
          <div className="font-mono text-[12.5px] text-am-950">{r.id}</div>
          <div className="text-[11.5px] text-am-500">
            {r.pilot} · {r.chemistry}
            {r.energy_kwh != null && ` · ${r.energy_kwh} kWh`}
          </div>
        </td>
        <td className="px-3 py-2.5 text-am-700">{r.producer}</td>
        <td className="px-3 py-2.5">{r.conformant ? <Badge tone="ok">Conformant</Badge> : <Badge tone="bad">Nonconformant</Badge>}</td>
        <td className="px-3 py-2.5">
          <span className="inline-flex items-center gap-1.5">
            {errors.length ? <Badge tone="bad">{errors.length} {errors.length === 1 ? "error" : "errors"}</Badge> : <Badge tone="ok">No errors</Badge>}
            {!r.agrees_with_label && <Badge tone="warn">{r.conformant ? "False alarm" : "Missed"}</Badge>}
          </span>
        </td>
        <td className="max-w-[320px] truncate px-3 py-2.5 text-am-600">{first ? first.message : "—"}</td>
      </tr>
      {isOpen && (
        <tr className="border-b border-am-100 bg-am-50">
          <td />
          <td colSpan={5} className="px-3 py-3">
            {r.planted_types.length > 0 && (
              <p className="mb-2 text-[12.5px] text-am-500">Planted by the dataset authors: {r.planted_types.map((t) => TYPE_LABEL[t] ?? t).join(", ")}</p>
            )}
            {r.issues.length === 0 ? (
              <p className="text-[12.5px] text-am-500">No contradictions found.</p>
            ) : (
              <ul className="space-y-1.5">
                {r.issues.map((i, n) => (
                  <li key={n} className="flex items-start gap-2 text-[12.5px]">
                    <Badge tone={i.severity === "error" ? "bad" : "warn"}>{i.severity}</Badge>
                    <span className="text-am-500">{TYPE_LABEL[i.type] ?? i.type}</span>
                    <span className="font-mono text-[11.5px] text-am-500">{i.field}</span>
                    <span className="text-am-800">{i.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function Select({ value, options, onChange }: { value: string; options: { id: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="h-8 rounded-lg border border-am-200 bg-white px-2 text-[13px] text-am-800">
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function Kpi({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="bg-white px-4 py-3">
      <dt className="text-[11.5px] text-am-500">{k}</dt>
      <dd className="mt-0.5 font-display text-[20px] font-semibold text-am-950">{v}</dd>
      {hint && <dd className="text-[11px] text-am-500">{hint}</dd>}
    </div>
  );
}
