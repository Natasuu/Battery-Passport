"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { useClientValue } from "@/lib/useClient";
import {
  Home,
  Layers,
  ListChecks,
  Search,
  Star,
  Inbox,
  Settings,
  HelpCircle,
  ChevronsUpDown,
  CalendarClock,
  RotateCcw,
  Store,
} from "lucide-react";
import { cx, Soon } from "./ui";
import { daysUntilDeadline } from "@/lib/scope";
import { resetDemo } from "@/lib/store";

export function useDaysLeft(): number | null {
  return useClientValue<number | null>(daysUntilDeadline, null);
}

type NavItem = { href: string; label: string; icon: typeof Home; soon?: boolean; count?: number };

const PRIMARY: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/passports", label: "Passports", icon: Layers },
  { href: "/check", label: "Do I need a passport?", icon: ListChecks },
];
const BUYING: NavItem[] = [
  { href: "/find", label: "Find batteries", icon: Store },
  { href: "#", label: "Watchlist", icon: Star, soon: true },
];
const INBOX: NavItem[] = [{ href: "#", label: "Data requests", icon: Inbox, soon: true, count: 2 }];

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="2" y="5" width="18" height="14" rx="3.5" className="fill-am-900" />
      <rect x="20.5" y="9.5" width="2" height="5" rx="1" className="fill-am-900" />
      <path d="M11.8 7.8 8 12.6h3l-.8 3.6 3.8-4.8h-3z" className="fill-am-300" />
    </svg>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  const inner = (
    <>
      <Icon className={cx("size-4", active ? "text-am-900" : "text-am-400")} strokeWidth={1.75} />
      <span className="flex-1 truncate">{item.label}</span>
      {item.count !== undefined && <span className="rounded-full bg-am-200 px-1.5 text-[11px] text-am-700">{item.count}</span>}
      {item.soon && <Soon />}
    </>
  );
  const cls = cx(
    "flex items-center gap-2.5 rounded-md px-2 h-8 text-[13.5px] transition-colors focus-visible:outline-2 focus-visible:outline-am-500",
    active ? "bg-am-100 text-am-950 font-medium" : "text-am-600 hover:bg-am-100/70 hover:text-am-900",
    item.soon && "cursor-not-allowed text-am-500"
  );
  if (item.soon)
    return (
      <span className={cls} title="Planned, not in the MVP yet" aria-disabled="true">
        {inner}
      </span>
    );
  return (
    <Link href={item.href} className={cls}>
      {inner}
    </Link>
  );
}

function SideNav() {
  const path = usePathname();
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <nav className="space-y-0.5">
        {PRIMARY.map((i) => (
          <NavLink key={i.label} item={i} active={isActive(i.href)} />
        ))}
      </nav>
      <div className="mb-1 mt-6 px-2 text-[11.5px] font-medium text-am-400">Buying</div>
      <nav className="space-y-0.5">
        {BUYING.map((i) => (
          <NavLink key={i.label} item={i} active={i.href !== "#" && isActive(i.href)} />
        ))}
      </nav>
    </>
  );
}

function StaticNav() {
  return (
    <>
      <nav className="space-y-0.5">
        {PRIMARY.map((i) => (
          <NavLink key={i.label} item={i} active={false} />
        ))}
      </nav>
      <div className="mb-1 mt-6 px-2 text-[11.5px] font-medium text-am-400">Buying</div>
      <nav className="space-y-0.5">
        {BUYING.map((i) => (
          <NavLink key={i.label} item={i} active={false} />
        ))}
      </nav>
    </>
  );
}

const MOBILE: { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/passports", label: "Passports" },
  { href: "/check", label: "Do I need one?" },
  { href: "/find", label: "Find batteries" },
];

/** Sidebar is hidden below md, so small screens get a scrollable tab row. */
function MobileNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto border-b border-am-200/70 bg-white px-3 py-1.5 md:hidden">
      {MOBILE.map((i) => {
        const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={cx("shrink-0 rounded-md px-2.5 py-1 text-[13px]", active ? "bg-am-100 font-medium text-am-950" : "text-am-600 hover:bg-am-100/70")}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const days = useDaysLeft();

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col border-r border-am-200 bg-white px-3 py-3 md:flex">
        <button className="mb-4 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-am-100" title="Switch organisation (planned)">
          <Logo className="size-7" />
          <span className="flex-1 leading-tight">
            <span className="block text-[13.5px] font-medium text-am-950">Helio Haus GmbH</span>
            <span className="block text-[11.5px] text-am-500">EU importer · Munich</span>
          </span>
          <ChevronsUpDown className="size-3.5 text-am-400" />
        </button>

        <Suspense fallback={<StaticNav />}>
          <SideNav />
        </Suspense>
        <div className="mb-1 mt-6 px-2 text-[11.5px] font-medium text-am-400">Inbox</div>
        <nav className="space-y-0.5">
          {INBOX.map((i) => (
            <NavLink key={i.label} item={i} active={false} />
          ))}
        </nav>

        <div className="mt-auto space-y-0.5">
          <NavLink item={{ href: "#", label: "Settings", icon: Settings, soon: true }} active={false} />
          <button onClick={() => resetDemo()} className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-[13px] text-am-500 hover:bg-am-100 hover:text-am-900">
            <RotateCcw className="size-4 text-am-400" strokeWidth={1.75} /> Reset demo data
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-am-200/70 bg-am-50/85 px-4 backdrop-blur sm:px-6">
          <Link href="/" className="md:hidden" aria-label="Home">
            <Logo className="size-7" />
          </Link>
          <label className="flex h-8 w-full min-w-0 max-w-md items-center gap-2 rounded-lg border border-am-200 bg-white px-2.5 text-[13px] text-am-400 focus-within:border-am-400 focus-within:ring-2 focus-within:ring-am-200">
            <Search className="size-3.5" />
            <input aria-label="Search" className="w-full min-w-0 bg-transparent text-am-900 outline-none placeholder:text-am-400" placeholder="Search passports, batteries, suppliers…" />
            <kbd className="hidden rounded border border-am-200 px-1 text-[10.5px] text-am-400 sm:inline">⌘K</kbd>
          </label>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-lg border border-am-200 bg-white px-2.5 h-8 text-[12.5px] text-am-600 sm:inline-flex">
              <CalendarClock className="size-3.5 text-am-500" strokeWidth={1.75} />
              {days === null ? "18 Feb 2027" : <>{days} days until 18 Feb 2027</>}
            </span>
            <button className="grid size-8 place-items-center rounded-lg text-am-500 hover:bg-am-100 hover:text-am-900" title="Help" aria-label="Help">
              <HelpCircle className="size-4" strokeWidth={1.75} />
            </button>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-am-300 text-[12px] font-medium text-am-800">HH</span>
          </div>
        </header>
        <Suspense fallback={null}>
          <MobileNav />
        </Suspense>
        <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      </div>
    </div>
  );
}
