"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { DEMO_REPLY } from "@/lib/demo";
import {
  Check,
  CheckCheck,
  CircleDashed,
  Copy,
  Eye,
  FlaskConical,
  GitCompare,
  GraduationCap,
  Mail,
  QrCode,
  Send,
  ShieldCheck,
  Factory,
  Zap,
  Globe,
  Lock,
  ArrowUp,
  ExternalLink,
} from "lucide-react";
import { FIELD_BY_KEY, isFilled, requiredFields, type Value } from "@/lib/fields";
import { CATEGORY_INFO } from "@/lib/scope";
import { updatePassport, usePassport, type Passport } from "@/lib/store";
import { cellStatus, cellSummary, ownerOf, OWNER_LABEL, passportCells, showValue, type Cell, type Owner } from "@/lib/mobile";
import { chaseCheck, chaseDraft, mentor, type MentorOut } from "@/lib/ai/client";
import { useClientValue } from "@/lib/useClient";
import { BatteryLegend, ChargeBattery, STATUS_COLOR, STATUS_LABEL } from "./Battery";
import { AiChip, Empty, Frame, Sheet, Spark, Thinking, TopBar, cx } from "./ui";

type Tab = "gaps" | "drafts" | "conflicts" | "all";
const OWNER_ICON: Record<Owner, typeof Factory> = { supplier: Factory, lab: FlaskConical, compliance: ShieldCheck };
const COMPANY = "Helio Haus GmbH";

export function PassportOwner({ id }: { id: string }) {
  const p = usePassport(id);
  const [tab, setTab] = useState<Tab | null>(null);
  const [field, setField] = useState<string | null>(null);
  const [chase, setChase] = useState<Owner | null>(null);
  const [qr, setQr] = useState(false);

  if (!p) return <Frame><TopBar back="/m" /><Empty icon={<QrCode className="size-9" />} title="Passport not found" /></Frame>;

  const cells = passportCells(p);
  const s = cellSummary(cells);
  const req = requiredFields(p.scope, p.values);
  const gaps = req.filter((f) => !isFilled(p.values[f.key]));
  const drafts = req.filter((f) => cellStatus(p, f.key) === "draft");
  const conflicts = Object.keys(p.conflicts ?? {}).filter((k) => p.conflicts![k].length);
  const current: Tab = tab ?? (conflicts.length ? "conflicts" : gaps.length ? "gaps" : drafts.length ? "drafts" : "all");
  const byOwner = (["supplier", "lab", "compliance"] as Owner[]).map((o) => ({ owner: o, fields: gaps.filter((f) => ownerOf(f.key) === o) })).filter((g) => g.fields.length);

  function approve(keys: string[]) {
    updatePassport(p!.id, { reviewed: { ...(p!.reviewed ?? {}), ...Object.fromEntries(keys.map((k) => [k, true])) } });
    navigator.vibrate?.(15);
  }

  function resolve(key: string, value: Value, source: string) {
    const rest = { ...(p!.conflicts ?? {}) };
    delete rest[key];
    updatePassport(p!.id, { values: { ...p!.values, [key]: value }, sources: { ...p!.sources, [key]: source }, conflicts: rest, reviewed: { ...(p!.reviewed ?? {}), [key]: true } });
  }

  return (
    <Frame>
      <TopBar
        back="/m/passports"
        title={p.name}
        right={
          <button onClick={() => setQr(true)} aria-label="QR code" className="grid size-10 cursor-pointer place-items-center rounded-full bg-ink-2 active:scale-90">
            <QrCode className="size-5" />
          </button>
        }
      />

      {/* Hero */}
      <section className="m-fade-up px-5 pt-2">
        <div className="flex items-end justify-between">
          <div>
            <div className="num text-[72px] font-bold leading-[0.85] tracking-[-0.05em]">
              {s.pct}
              <span className="ml-1 text-[26px] text-fg-2">%</span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-[12.5px] text-fg-3">
              {p.scope.category && <span className="rounded-full bg-ink-2 px-2.5 py-1 text-fg-2">{CATEGORY_INFO[p.scope.category].short}</span>}
              <span className={cx("rounded-full px-2.5 py-1", p.status === "published" ? "bg-charge/15 text-charge" : "bg-ink-2 text-fg-2")}>
                {p.status === "published" ? "● Live" : "○ Draft"}
              </span>
            </div>
          </div>
          <AiChip />
        </div>
        <div className="mt-5">
          <ChargeBattery cells={cells} onCell={(c: Cell) => setField(c.key)} />
        </div>
        <div className="mt-3">
          <BatteryLegend cells={cells} />
        </div>
      </section>

      {/* Tabs */}
      <div className="m-noscroll mt-6 flex gap-2 overflow-x-auto px-5">
        {(
          [
            ["conflicts", "Detective", conflicts.length, GitCompare, "var(--color-clash)"],
            ["gaps", "Gaps", gaps.length, CircleDashed, "var(--color-gap)"],
            ["drafts", "AI drafts", drafts.length, Spark, "var(--color-review)"],
            ["all", "All", req.length, Eye, "var(--color-fg-2)"],
          ] as const
        )
          .filter(([t, , n]) => t === "all" || n > 0)
          .map(([t, label, n, Icon, color]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cx(
                "flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-[13.5px] font-medium transition active:scale-95",
                current === t ? "border-fg bg-fg text-ink" : "border-edge bg-ink-1 text-fg-2"
              )}
            >
              <span style={{ color: current === t ? undefined : color }}>
                <Icon className="size-4" />
              </span>
              {label}
              <span className="num text-[12px] opacity-70">{n}</span>
            </button>
          ))}
      </div>

      <div className="px-5 pt-4">
        {current === "conflicts" &&
          conflicts.map((key) => {
            const f = FIELD_BY_KEY[key];
            const opts = [{ value: p.values[key], source: p.sources[key] ?? "" }, ...p.conflicts![key]];
            return (
              <div key={key} className="m-card m-pop mb-3 p-4">
                <div className="mb-3 flex items-center gap-2 text-[14px] font-medium">
                  <GitCompare className="size-4 text-clash" /> {f?.label}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {opts.map((o, i) => (
                    <button key={i} onClick={() => resolve(key, o.value, o.source)} className="cursor-pointer rounded-2xl border border-edge-2 bg-ink-2 p-3 text-left transition active:scale-95">
                      <div className="num text-[24px] font-semibold leading-none">
                        {String(o.value)}
                        <span className="ml-1 text-[12px] text-fg-2">{f?.unit}</span>
                      </div>
                      <div className="mt-2 line-clamp-2 text-[11px] text-fg-3">{o.source}</div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}

        {current === "gaps" &&
          byOwner.map(({ owner, fields }, gi) => {
            const Icon = OWNER_ICON[owner];
            const st = p.chase?.[owner];
            return (
              <div key={owner} className="m-card m-fade-up mb-3 p-4" style={{ ["--d" as string]: gi }}>
                <div className="flex items-center gap-3">
                  <span className="grid size-11 place-items-center rounded-2xl bg-ink-3">
                    <Icon className="size-5" />
                  </span>
                  <div className="flex-1">
                    <div className="text-[15px] font-semibold">{OWNER_LABEL[owner]}</div>
                    <div className="text-[12px] text-fg-3">{fields.length} missing</div>
                  </div>
                  {st && <ChaseBadge status={st.status} />}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {fields.map((f) => (
                    <button
                      key={f.key}
                      onClick={() => setField(f.key)}
                      className="cursor-pointer rounded-full border border-gap/40 bg-gap/10 px-3 py-1.5 text-[12.5px] text-[#ff8fb5] active:scale-95"
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button onClick={() => setChase(owner)} className="m-btn m-btn-spark-soft m-btn-sm mt-4 w-full">
                  <Spark className="size-4" /> {st ? "Open request" : `Ask ${OWNER_LABEL[owner].toLowerCase()}`}
                </button>
              </div>
            );
          })}

        {current === "drafts" && (
          <>
            <button onClick={() => approve(drafts.map((f) => f.key))} className="m-btn m-btn-ghost mb-3 w-full">
              <CheckCheck /> Approve all {drafts.length}
            </button>
            {drafts.map((f, i) => (
              <div key={f.key} className="m-card m-fade-up mb-2 flex items-center gap-3 p-3.5" style={{ ["--d" as string]: Math.min(i, 8) }}>
                <button onClick={() => setField(f.key)} className="min-w-0 flex-1 cursor-pointer text-left">
                  <div className="text-[12px] text-fg-3">{f.label}</div>
                  <div className="num truncate text-[16px] font-medium">{showValue(f, p.values[f.key])}</div>
                  <div className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-review/80">
                    <Spark className="size-3 shrink-0" /> {p.sources[f.key]}
                  </div>
                </button>
                <button onClick={() => approve([f.key])} aria-label={`Approve ${f.label}`} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-charge/15 text-charge active:scale-90">
                  <Check className="size-5" strokeWidth={2.4} />
                </button>
              </div>
            ))}
          </>
        )}

        {current === "all" &&
          req.map((f) => {
            const st = cellStatus(p, f.key);
            return (
              <button key={f.key} onClick={() => setField(f.key)} className="flex w-full cursor-pointer items-center gap-3 border-b border-edge py-3 text-left last:border-0">
                <i className="size-2.5 shrink-0 rounded-[3px]" style={{ background: STATUS_COLOR[st] }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px]">{f.label}</span>
                  <span className="num block truncate text-[12px] text-fg-3">{showValue(f, p.values[f.key])}</span>
                </span>
                <AccessIcon v={f.visibility} />
              </button>
            );
          })}
      </div>

      {/* Publish */}
      <div className="px-5 pt-6">
        {p.status === "published" ? (
          <Link href={`/m/p/${p.id}`} className="m-btn m-btn-light w-full">
            <Globe /> Open public passport
          </Link>
        ) : (
          <button
            onClick={() => {
              updatePassport(p.id, { status: "published" });
              navigator.vibrate?.([30, 50, 30]);
              setQr(true);
            }}
            className="m-btn m-btn-charge w-full"
          >
            <Zap /> Publish{s.missing ? ` with ${s.missing} gaps` : ""}
          </button>
        )}
      </div>

      <FieldSheet p={p} fieldKey={field} onClose={() => setField(null)} onApprove={(k) => approve([k])} />
      {chase && <ChaseSheet p={p} owner={chase} keys={gaps.filter((f) => ownerOf(f.key) === chase).map((f) => f.key)} onClose={() => setChase(null)} />}
      <QrSheet p={p} open={qr} onClose={() => setQr(false)} />
    </Frame>
  );
}

function AccessIcon({ v }: { v: "public" | "legitimate" | "authority" }) {
  const Icon = v === "public" ? Globe : v === "legitimate" ? Lock : ShieldCheck;
  return <Icon className="size-4 shrink-0 text-fg-3" aria-label={v} />;
}

function ChaseBadge({ status }: { status: "sent" | "answered" | "not_enough" }) {
  const map = {
    sent: ["Sent", "bg-volt/15 text-volt"],
    answered: ["Answered", "bg-charge/15 text-charge"],
    not_enough: ["Not enough", "bg-gap/15 text-gap"],
  } as const;
  return <span className={cx("rounded-full px-2.5 py-1 text-[11.5px] font-medium", map[status][1])}>{map[status][0]}</span>;
}

/* ------------------------------------------------------------------ */
/* Field sheet: edit + Junior mentor                                   */
/* ------------------------------------------------------------------ */

const mentorCache = new Map<string, MentorOut>();

function FieldSheet({ p, fieldKey, onClose, onApprove }: { p: Passport; fieldKey: string | null; onClose: () => void; onApprove: (k: string) => void }) {
  const f = fieldKey ? FIELD_BY_KEY[fieldKey] : null;
  const [m, setM] = useState<MentorOut | null>(null);
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [draft, setDraft] = useState<Value>(undefined);

  useEffect(() => {
    if (!fieldKey) return;
    let on = true;
    const cached = mentorCache.get(fieldKey);
    Promise.resolve(cached ?? mentor(fieldKey, p.scope.category).catch(() => null)).then((r) => {
      if (!on) return;
      if (r) mentorCache.set(fieldKey, r);
      setM(r);
      setDraft(p.values[fieldKey]);
      setAnswer(null);
      setQ("");
    });
    return () => {
      on = false;
      setM(null);
    };
  }, [fieldKey, p.scope.category, p.values]);

  if (!f || !fieldKey) return null;
  const st = cellStatus(p, fieldKey);

  async function ask() {
    if (!q.trim() || !fieldKey) return;
    setAsking(true);
    try {
      const r = await mentor(fieldKey, p.scope.category, q);
      setAnswer(r.answer);
    } catch (e) {
      setAnswer(e instanceof Error ? e.message : "Failed");
    }
    setAsking(false);
  }

  function save() {
    if (!fieldKey) return;
    const sources = { ...p.sources };
    if (JSON.stringify(draft) !== JSON.stringify(p.values[fieldKey])) delete sources[fieldKey];
    updatePassport(p.id, { values: { ...p.values, [fieldKey]: draft }, sources });
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={f.label}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="rounded-full px-2.5 py-1 text-[11.5px] font-medium" style={{ background: `color-mix(in srgb, ${STATUS_COLOR[st]} 16%, transparent)`, color: STATUS_COLOR[st] }}>
          {STATUS_LABEL[st]}
        </span>
        <span className="flex items-center gap-1 rounded-full bg-ink-2 px-2.5 py-1 text-[11.5px] text-fg-2">
          <AccessIcon v={f.visibility} /> {f.visibility === "public" ? "Public" : f.visibility === "legitimate" ? "Restricted" : "Authorities"}
        </span>
        <span className="flex items-center gap-1 rounded-full bg-ink-2 px-2.5 py-1 text-[11.5px] text-fg-2">{OWNER_LABEL[ownerOf(fieldKey)]}</span>
      </div>

      {/* Mentor */}
      <div className={cx("rounded-3xl border border-spark/25 bg-spark/[0.07] p-4", !m && "m-ai-glow")}>
        <div className="mb-3 flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.1em] text-[#f0a387]">
          <GraduationCap className="size-4" /> Mentor
        </div>
        {!m ? (
          <Thinking label="Thinking" />
        ) : (
          <div className="grid gap-3">
            <MentorRow emoji="what" text={m.what} />
            <MentorRow emoji="why" text={m.why} />
            <MentorRow emoji="who" text={m.who} />
          </div>
        )}
        {answer && <p className="m-fade-up mt-3 rounded-2xl bg-ink-1 p-3 text-[14px]">{answer}</p>}
        <div className="mt-3 flex items-center gap-2 rounded-full border border-edge bg-ink-1 py-1 pl-4 pr-1">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && ask()}
            placeholder="Ask about this field"
            className="h-9 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-fg-3"
          />
          <button onClick={ask} disabled={asking || !q.trim()} aria-label="Ask" className="grid size-9 cursor-pointer place-items-center rounded-full bg-spark text-[#1f0d06] disabled:opacity-40">
            {asking ? <Spark className="size-4" spinning /> : <ArrowUp className="size-4" strokeWidth={2.4} />}
          </button>
        </div>
      </div>

      {/* Value */}
      <div className="mt-5">
        <ValueInput f={f} value={draft} onChange={setDraft} />
        {p.sources[fieldKey] && (
          <div className="mt-2 flex items-center gap-1.5 text-[12px] text-fg-3">
            <Spark className="size-3 text-spark" /> {p.sources[fieldKey]}
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {st === "draft" ? (
            <button
              onClick={() => {
                onApprove(fieldKey);
                onClose();
              }}
              className="m-btn m-btn-ghost"
            >
              <Check /> Approve
            </button>
          ) : (
            <span />
          )}
          <button onClick={save} className="m-btn m-btn-light">
            Save
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function MentorRow({ emoji, text }: { emoji: "what" | "why" | "who"; text: string }) {
  const label = { what: "What", why: "Why", who: "Who" }[emoji];
  return (
    <div className="m-fade-up flex gap-3">
      <span className="w-10 shrink-0 pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{label}</span>
      <span className="text-[14.5px] leading-snug">{text}</span>
    </div>
  );
}

function ValueInput({ f, value, onChange }: { f: NonNullable<(typeof FIELD_BY_KEY)[string]>; value: Value; onChange: (v: Value) => void }) {
  const base = "h-12 w-full rounded-2xl border border-edge bg-ink-2 px-4 text-[15px] outline-none focus:border-edge-2";
  if (f.type === "select" || f.type === "multiselect") {
    const arr = Array.isArray(value) ? value : [];
    return (
      <div className="flex flex-wrap gap-2">
        {f.options!.map((o) => {
          const on = f.type === "select" ? value === o : arr.includes(o);
          return (
            <button
              key={o}
              onClick={() => onChange(f.type === "select" ? o : on ? arr.filter((x) => x !== o) : [...arr, o])}
              className={cx("h-10 cursor-pointer rounded-full border px-4 text-[13.5px] transition active:scale-95", on ? "border-charge bg-charge/15 text-charge" : "border-edge bg-ink-2 text-fg-2")}
            >
              {o}
            </button>
          );
        })}
      </div>
    );
  }
  if (f.type === "boolean")
    return (
      <button onClick={() => onChange(!value)} className={cx("m-btn w-full", value ? "m-btn-charge" : "m-btn-ghost")}>
        {value ? <Check /> : null} {value ? "Yes" : "No"}
      </button>
    );
  if (f.type === "textarea")
    return <textarea value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} rows={3} className={cx(base, "h-auto py-3")} />;
  return (
    <div className="relative">
      <input
        type={f.type === "number" ? "number" : f.type === "month" ? "month" : "text"}
        inputMode={f.type === "number" ? "decimal" : undefined}
        value={(value as string) ?? ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={f.type === "file" ? "Document name or link" : f.placeholder}
        className={cx(base, "num", f.unit && "pr-16")}
      />
      {f.unit && <span className="num absolute right-4 top-1/2 -translate-y-1/2 text-[13px] text-fg-3">{f.unit}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Supplier chaser                                                     */
/* ------------------------------------------------------------------ */

function ChaseSheet({ p, owner, keys, onClose }: { p: Passport; owner: Owner; keys: string[]; onClose: () => void }) {
  const st = p.chase?.[owner];
  const [subject, setSubject] = useState(st?.subject ?? "");
  const [body, setBody] = useState(st?.followUp ?? st?.body ?? "");
  const [busy, setBusy] = useState<"draft" | "check" | null>(null);
  const [reply, setReply] = useState("");
  const [result, setResult] = useState<{ found: { key: string; value: string }[]; missing: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const label = OWNER_LABEL[owner];

  async function draft() {
    setBusy("draft");
    setErr(null);
    try {
      const r = await chaseDraft({ owner: label, battery: p.name, company: COMPANY, keys });
      setSubject(r.subject);
      setBody(r.body);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed");
    }
    setBusy(null);
  }

  function markSent() {
    updatePassport(p.id, { chase: { ...(p.chase ?? {}), [owner]: { status: "sent", subject, body } } });
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  async function check() {
    setBusy("check");
    setErr(null);
    try {
      const r = await chaseCheck({ owner: label, battery: p.name, keys, reply });
      setResult(r);
      const values = { ...p.values };
      const sources = { ...p.sources };
      for (const f of r.found) {
        if (f.value && FIELD_BY_KEY[f.key]) {
          values[f.key] = FIELD_BY_KEY[f.key].type === "number" ? (f.value.match(/-?\d+(\.\d+)?/)?.[0] ?? f.value) : f.value;
          sources[f.key] = `Reply from ${label.toLowerCase()}`;
        }
      }
      const status = r.missing.length ? "not_enough" : "answered";
      updatePassport(p.id, { values, sources, chase: { ...(p.chase ?? {}), [owner]: { status, subject, body, followUp: r.followUp } } });
      if (r.followUp) setBody(r.followUp);
      navigator.vibrate?.(status === "answered" ? [20, 40, 20] : 60);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed");
    }
    setBusy(null);
  }

  return (
    <Sheet open onClose={onClose} title={<span className="flex items-center gap-2"><Send className="size-5 text-spark" /> Ask {label.toLowerCase()}</span>}>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {keys.map((k) => (
          <span key={k} className="rounded-full bg-gap/10 px-3 py-1 text-[12px] text-[#ff8fb5]">
            {FIELD_BY_KEY[k]?.label}
          </span>
        ))}
      </div>

      {!body && !busy && (
        <button onClick={draft} className="m-btn m-btn-spark w-full">
          <Spark className="size-4" /> Draft email
        </button>
      )}
      {busy === "draft" && (
        <div className="m-ai-glow grid place-items-center rounded-3xl bg-ink-2 py-10">
          <Thinking label="Writing" />
        </div>
      )}

      {body && (
        <div className="m-fade-up grid gap-2">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className="h-11 rounded-2xl border border-edge bg-ink-2 px-4 text-[14px] font-medium outline-none" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} className="rounded-2xl border border-edge bg-ink-2 p-4 text-[13.5px] leading-relaxed outline-none" />
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => navigator.clipboard?.writeText(`${subject}\n\n${body}`)} className="m-btn m-btn-ghost">
              <Copy /> Copy
            </button>
            <button onClick={markSent} className="m-btn m-btn-light">
              <Mail /> Send
            </button>
          </div>
        </div>
      )}

      {/* Reply check */}
      {(st || body) && (
        <div className="mt-6 border-t border-edge pt-5">
          <div className="mb-2 flex items-center gap-2 text-[15px] font-semibold">
            <Spark className="size-4 text-spark" /> Check the reply
          </div>
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={4}
            placeholder="Paste the supplier's answer"
            className="w-full rounded-2xl border border-edge bg-ink-2 p-4 text-[13.5px] outline-none placeholder:text-fg-3"
          />
          {!reply && (
            <button onClick={() => setReply(DEMO_REPLY)} className="mt-2 cursor-pointer rounded-full border border-edge px-3 py-1.5 text-[12px] text-fg-2 active:scale-95">
              Use example reply
            </button>
          )}
          <button onClick={check} disabled={!reply.trim() || busy !== null} className="m-btn m-btn-spark-soft mt-2 w-full">
            {busy === "check" ? <Spark className="size-4" spinning /> : <Spark className="size-4" />} Check
          </button>
          {result && (
            <div className="m-pop mt-4 rounded-3xl border p-4" style={{ borderColor: result.missing.length ? "var(--color-gap)" : "var(--color-charge)" }}>
              <div className={cx("mb-3 font-tight text-[20px] font-semibold", result.missing.length ? "text-gap" : "text-charge")}>
                {result.missing.length ? "Not enough, ask again" : "All answered"}
              </div>
              {result.found.map((f) => (
                <div key={f.key} className="flex items-center gap-2 py-1 text-[13.5px]">
                  <Check className="size-4 text-charge" /> {FIELD_BY_KEY[f.key]?.label} <b className="num ml-auto font-medium">{f.value}</b>
                </div>
              ))}
              {result.missing.map((k) => (
                <div key={k} className="flex items-center gap-2 py-1 text-[13.5px] text-fg-2">
                  <CircleDashed className="size-4 text-gap" /> {FIELD_BY_KEY[k]?.label}
                </div>
              ))}
              {result.missing.length > 0 && <p className="mt-2 text-[12px] text-fg-3">Follow-up drafted above.</p>}
            </div>
          )}
        </div>
      )}
      {err && <p className="mt-3 text-[13px] text-gap">{err}</p>}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* QR                                                                  */
/* ------------------------------------------------------------------ */

function QrSheet({ p, open, onClose }: { p: Passport; open: boolean; onClose: () => void }) {
  const origin = useClientValue(() => window.location.origin, "");
  const url = `${origin}/m/p/${p.id}`;
  return (
    <Sheet open={open} onClose={onClose} title={p.status === "published" ? "Live" : "Preview QR"}>
      <div className="grid justify-items-center gap-4 pb-2">
        <div className="m-pop rounded-[28px] bg-white p-5 shadow-[0_0_60px_rgba(52,227,154,.35)]">
          <QRCodeSVG value={url} size={220} bgColor="#ffffff" fgColor="#0b0d10" level="M" />
        </div>
        <div className="num max-w-full truncate text-[12px] text-fg-3">{url}</div>
        <div className="grid w-full grid-cols-2 gap-2">
          <button onClick={() => navigator.clipboard?.writeText(url)} className="m-btn m-btn-ghost">
            <Copy /> Copy link
          </button>
          <Link href={`/m/p/${p.id}`} className="m-btn m-btn-light">
            <ExternalLink /> Open
          </Link>
        </div>
      </div>
    </Sheet>
  );
}
