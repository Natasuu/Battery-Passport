"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Lock, ShieldCheck, Globe, Sparkles } from "lucide-react";
import type { Visibility } from "@/lib/fields";
import { VISIBILITY_HELP, VISIBILITY_LABEL } from "@/lib/fields";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost";
const btn: Record<Variant, string> = {
  primary: "bg-am-900 text-white hover:bg-am-700 shadow-[0_1px_0_rgba(255,255,255,0.08)_inset,0_1px_2px_rgba(10,8,12,0.2)]",
  secondary: "bg-white text-am-900 border border-am-200 hover:border-am-300 hover:bg-am-50 shadow-[0_1px_2px_rgba(10,8,12,0.04)]",
  ghost: "text-am-600 hover:text-am-900 hover:bg-am-100",
};
const btnBase =
  "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 h-9 sm:h-8 text-[13px] font-medium transition-colors active:translate-y-px disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-am-500";

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cx(btnBase, btn[variant], className)} {...p} />;
}

export function ButtonLink({ variant = "primary", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cx(btnBase, btn[variant], className)} {...p} />;
}

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cx("rounded-xl border border-am-200 bg-white shadow-[0_1px_2px_rgba(10,8,12,0.04)]", className)} {...p} />;
}

export function Badge({ tone = "neutral", children, className }: { tone?: "neutral" | "ok" | "warn" | "bad" | "accent"; children: ReactNode; className?: string }) {
  const tones = {
    neutral: "bg-am-100 text-am-600",
    ok: "bg-ok-soft text-ok",
    warn: "bg-warn-soft text-warn",
    bad: "bg-bad-soft text-bad",
    accent: "bg-am-200 text-am-700",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium leading-4", tones[tone], className)}>{children}</span>;
}

/** Marks an affordance that is planned but not built yet. */
export function Soon({ className }: { className?: string }) {
  return <span className={cx("shrink-0 rounded px-1 py-px text-[10px] font-medium uppercase leading-none tracking-wide text-am-500 ring-1 ring-am-300", className)}>Soon</span>;
}

export function AiTag({ source }: { source: string }) {
  return (
    <span title={`Prefilled by AI from ${source}`} className="inline-flex items-center gap-1 rounded-md bg-am-100 px-1.5 py-0.5 text-[11px] text-am-600">
      <Sparkles className="size-3" strokeWidth={1.75} /> {source}
    </span>
  );
}

export function VisibilityTag({ v, compact }: { v: Visibility; compact?: boolean }) {
  const Icon = v === "public" ? Globe : v === "legitimate" ? Lock : ShieldCheck;
  return (
    <span title={VISIBILITY_HELP[v]} className={cx("inline-flex items-center gap-1 text-[11.5px]", v === "public" ? "text-am-500" : "text-am-700")}>
      <Icon className="size-3" strokeWidth={1.75} />
      {!compact && VISIBILITY_LABEL[v]}
    </span>
  );
}

export function Progress({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-am-100", className)}>
      <div className={cx("h-full rounded-full transition-all", pct === 100 ? "bg-ok" : "bg-am-500")} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Ring({ pct, size = 56 }: { pct: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-label={`${pct}% complete`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={5} className="stroke-am-100" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct / 100)}
        className={cx("transition-all duration-500", pct === 100 ? "stroke-ok" : "stroke-am-500")}
      />
    </svg>
  );
}

export function PageHeader({ eyebrow, title, children, actions }: { eyebrow?: ReactNode; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 text-[12.5px] text-am-500">{eyebrow}</div>}
        <h1 className="text-[24px] font-semibold leading-tight text-am-950 sm:text-[28px]">{title}</h1>
        {children && <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-am-600">{children}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatusPill({ status }: { status: "draft" | "published" }) {
  return status === "published" ? (
    <Badge tone="ok">
      <span className="size-1.5 rounded-full bg-ok" /> Published
    </Badge>
  ) : (
    <Badge tone="neutral">
      <span className="size-1.5 rounded-full bg-am-400" /> Draft
    </Badge>
  );
}

/** Horizontal scroll wrapper so wide tables stay usable on small screens. */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto [&>table]:min-w-[640px]">{children}</div>;
}

/** Quiet empty state for lists and tables. */
export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <Card className="grid place-items-center px-6 py-14 text-center">
      {icon && <span className="text-am-400">{icon}</span>}
      <p className="mt-3 text-[14px] font-medium text-am-900">{title}</p>
      {children && <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-am-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}
