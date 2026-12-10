"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import { ChevronLeft, House, Layers, ScanLine, Search, X, Sparkles } from "lucide-react";
import { useAiStatus } from "@/lib/ai/client";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/** Phone-width column. On a laptop it shows as a centred phone. */
export function Frame({ children, tabs = true }: { children: ReactNode; tabs?: boolean }) {
  return (
    <div className="m min-h-dvh">
      <div className={cx("relative mx-auto min-h-dvh max-w-[440px] sm:border-x sm:border-edge", tabs && "pb-28")}>{children}</div>
      {tabs && (
        <Suspense fallback={null}>
          <TabBar />
        </Suspense>
      )}
    </div>
  );
}

export function TopBar({ title, back, right }: { title?: ReactNode; back?: string | true; right?: ReactNode }) {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-ink/85 px-4 backdrop-blur-md">
      {back && (
        <button
          aria-label="Back"
          onClick={() => (back === true ? router.back() : router.push(back))}
          className="-ml-1.5 grid size-10 cursor-pointer place-items-center rounded-full text-fg transition active:scale-90 active:bg-ink-2"
        >
          <ChevronLeft className="size-6" strokeWidth={1.9} />
        </button>
      )}
      <div className="min-w-0 flex-1 truncate font-tight text-[16px] font-semibold">{title}</div>
      {right}
    </header>
  );
}

const TABS = [
  { href: "/m", icon: House, label: "Home" },
  { href: "/m/passports", icon: Layers, label: "Passports" },
  { href: "/m/scan", icon: ScanLine, label: "Scan", center: true },
  { href: "/m/find", icon: Search, label: "Find" },
  { href: "/m/new", icon: Sparkles, label: "Create" },
];

function TabBar() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[440px] px-4 pb-[max(env(safe-area-inset-bottom),12px)]">
      <div className="flex h-[66px] items-center justify-around rounded-[28px] border border-edge bg-ink-1/90 px-2 shadow-[0_12px_40px_rgba(0,0,0,.5)] backdrop-blur-xl">
        {TABS.map((t) => {
          const on = t.href === "/m" ? path === "/m" : path.startsWith(t.href);
          const Icon = t.icon;
          if (t.center)
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-label={t.label}
                className="-mt-7 grid size-[62px] place-items-center rounded-full bg-charge text-[#04120c] shadow-[0_0_32px_rgba(52,227,154,.45)] transition active:scale-90"
              >
                <Icon className="size-7" strokeWidth={2} />
              </Link>
            );
          return (
            <Link key={t.href} href={t.href} aria-label={t.label} className={cx("flex w-14 flex-col items-center gap-1 text-[10.5px] transition active:scale-90", on ? "text-fg" : "text-fg-3")}>
              <Icon className={cx("size-[22px]", t.icon === Sparkles && "text-spark")} strokeWidth={on ? 2.1 : 1.75} />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Bottom sheet. */
export function Sheet({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="m fixed inset-0 z-50 !bg-transparent">
      <div className="m-backdrop absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="m-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] max-w-[440px] overflow-y-auto rounded-t-[30px] border-t border-edge bg-ink-1 px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-3"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-edge-2" />
        <div className="sticky -top-3 z-10 -mx-5 mb-3 flex items-center gap-2 bg-ink-1 px-5 py-2">
          <div className="min-w-0 flex-1 font-tight text-[19px] font-semibold">{title}</div>
          <button aria-label="Close" onClick={onClose} className="grid size-9 cursor-pointer place-items-center rounded-full bg-ink-2 text-fg-2 active:scale-90">
            <X className="size-[18px]" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Claude-like sparkle: four soft petals. Spins while thinking. */
export function Spark({ className, spinning }: { className?: string; spinning?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={cx(className, spinning && "m-spark-spin")} aria-hidden>
      <path
        fill="currentColor"
        d="M12 1.5c.5 4.6 1.9 6.9 4 8.1 1.4.8 3.6 1.4 6.5 2.4-2.9 1-5.1 1.6-6.5 2.4-2.1 1.2-3.5 3.5-4 8.1-.5-4.6-1.9-6.9-4-8.1C6.6 13.6 4.4 13 1.5 12c2.9-1 5.1-1.6 6.5-2.4 2.1-1.2 3.5-3.5 4-8.1Z"
      />
    </svg>
  );
}

export function Thinking({ label = "Claude is reading" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-[#f0a387]">
      <Spark className="size-4 text-spark" spinning />
      {label}
      <span className="m-dots" aria-hidden>
        <span />
        <span />
        <span />
      </span>
    </span>
  );
}

export function AiChip() {
  const s = useAiStatus();
  if (!s) return null;
  return (
    <span
      className={cx(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium",
        s.live ? "bg-spark/15 text-[#f0a387]" : "bg-ink-2 text-fg-3"
      )}
      title={s.live ? `Live AI: ${s.model}` : "Demo mode: add ANTHROPIC_API_KEY to .env.local"}
    >
      <Spark className={cx("size-3", s.live ? "text-spark" : "text-fg-3")} />
      {s.live ? "AI live" : "AI demo"}
    </span>
  );
}

export function Empty({ icon, title, action }: { icon: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-4 px-8 py-20 text-center">
      <div className="m-pop grid size-20 place-items-center rounded-[28px] bg-ink-2 text-fg-2">{icon}</div>
      <p className="font-tight text-[18px] font-semibold">{title}</p>
      {action}
    </div>
  );
}
