"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, ListChecks, FilePlus2, Store, ScanLine, Inbox, Sparkles } from "lucide-react";
import { usePassports } from "@/lib/store";
import { readiness } from "@/lib/fields";
import { SAMPLE_BATTERIES } from "@/lib/samples";
import { Card, Soon, cx } from "@/components/ui";
import { PassportTable } from "@/components/PassportTable";

export default function HomePage() {
  const passports = usePassports();
  const router = useRouter();
  const [q, setQ] = useState("");
  const published = passports.filter((p) => p.status === "published").length;
  const drafts = passports.length - published;
  const openGaps = passports.reduce((n, p) => n + readiness(p.scope, p.values).missing.length, 0);

  function check(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim().toLowerCase();
    const hit = passports.find((p) => p.id.toLowerCase() === term || p.name.toLowerCase().includes(term) || String(p.values.modelIdentifier ?? "").toLowerCase() === term);
    router.push(hit && term ? `/passport/${hit.id}` : "/find");
  }

  return (
    <div className="space-y-8 sm:space-y-10">
      <section>
        <div className="mb-2 text-[12.5px] text-am-500">Helio Haus GmbH</div>
        <h1 className="max-w-2xl text-[26px] font-semibold leading-[1.1] text-am-950 sm:text-[32px]">Get your batteries passport-ready</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-am-600">
          From 18 February 2027, EV, light-vehicle and industrial batteries over 2 kWh need a digital passport to be sold in the EU. If you import them, the passport is
          yours to keep.
        </p>

        <form onSubmit={check} className="mt-6 flex max-w-2xl items-center gap-2 rounded-xl border border-am-200 bg-white p-1.5 shadow-[0_1px_2px_rgba(10,8,12,0.04)] focus-within:border-am-400 focus-within:ring-2 focus-within:ring-am-200">
          <ScanLine className="ml-2 size-4 text-am-400" strokeWidth={1.75} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-am-400"
            placeholder="Check a passport: enter a passport ID, model or battery name"
            aria-label="Check a passport"
          />
          <button className="h-9 shrink-0 rounded-lg bg-am-900 px-4 text-[13px] font-medium text-white transition-colors hover:bg-am-700 active:translate-y-px">Check</button>
        </form>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <ActionCard
          href="/check"
          icon={ListChecks}
          title="Do I need a passport?"
          text="Answer a few questions about your battery and see which rules apply."
          meta="About 1 minute"
        />
        <ActionCard
          href="/passports/new"
          icon={FilePlus2}
          title="Create a passport"
          text="Upload a datasheet. We prefill what we can and show you what's missing."
          meta="For batteries you place on the EU market"
          primary
        />
        <ActionCard
          href="/find"
          icon={Store}
          title="Find passport-ready batteries"
          text="Browse batteries from suppliers that already publish passports."
          meta={`${SAMPLE_BATTERIES.filter((b) => b.needsPassport).length} batteries · preview`}
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <div className="mb-3 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-[17px] font-semibold text-am-950">Your passports</h2>
              <p className="text-[13px] text-am-500">The batteries you place on the EU market. Published passports appear in the buyer catalogue.</p>
            </div>
            <Link href="/passports" className="shrink-0 rounded text-[13px] text-am-600 hover:text-am-950">
              View all
            </Link>
          </div>
          <PassportTable passports={passports.slice(0, 5)} />
        </div>

        <aside className="space-y-3">
          <Card className="p-4">
            <div className="text-[12.5px] text-am-500">Readiness</div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Mini k="Published" v={published} />
              <Mini k="Drafts" v={drafts} />
              <Mini k="Open gaps" v={openGaps} />
            </div>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[13.5px] font-medium text-am-900">
                <Inbox className="size-4 text-am-400" strokeWidth={1.75} /> Data requests
              </span>
              <Soon />
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-am-500">Buyers will be able to ask for a missing value. Requests land here and in your gap list.</p>
            <div className="mt-3 space-y-2 opacity-60" aria-hidden>
              <RequestRow who="Velo Werk GmbH" what="Renewable content share" />
              <RequestRow who="Ecocycle Recycling" what="Dismantling manual" />
            </div>
          </Card>
          <Card className="p-4">
            <span className="flex items-center gap-2 text-[13.5px] font-medium text-am-900">
              <Sparkles className="size-4 text-am-400" strokeWidth={1.75} /> Invite your supplier
            </span>
            <p className="mt-2 text-[12.5px] leading-relaxed text-am-500">
              Let your non-EU manufacturer fill the passport on your behalf. You review and publish; you stay responsible.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <span className="text-[12.5px] text-am-400">Coming after the MVP</span>
              <Soon />
            </div>
          </Card>
        </aside>
      </section>
    </div>
  );
}

function ActionCard({ href, icon: Icon, title, text, meta, primary }: { href: string; icon: typeof Store; title: string; text: string; meta: string; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={cx(
        "group relative flex flex-col rounded-xl border p-5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-am-500",
        primary ? "border-am-800 bg-am-900 text-white hover:bg-am-800" : "border-am-200 bg-white hover:border-am-300 hover:shadow-[0_4px_16px_-6px_rgba(10,8,12,0.12)]"
      )}
    >
      <span className={cx("grid size-9 place-items-center rounded-lg", primary ? "bg-white/10 text-am-200" : "bg-am-100 text-am-600")}>
        <Icon className="size-[18px]" strokeWidth={1.75} />
      </span>
      <h3 className={cx("mt-5 text-[16px] font-semibold", primary ? "text-white" : "text-am-950")}>{title}</h3>
      <p className={cx("mt-1.5 text-[13.5px] leading-relaxed", primary ? "text-am-300" : "text-am-600")}>{text}</p>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <span className="text-[12px] text-am-400">{meta}</span>
        <ArrowRight className={cx("size-4 transition-transform group-hover:translate-x-0.5", primary ? "text-white" : "text-am-400")} />
      </div>
    </Link>
  );
}

function Mini({ k, v }: { k: string; v: number }) {
  return (
    <div>
      <div className="font-display text-[22px] font-semibold text-am-950">{v}</div>
      <div className="text-[11.5px] text-am-500">{k}</div>
    </div>
  );
}

function RequestRow({ who, what }: { who: string; what: string }) {
  return (
    <div className="rounded-lg border border-am-100 bg-am-50 px-2.5 py-2">
      <div className="text-[12.5px] font-medium text-am-800">{what}</div>
      <div className="text-[11.5px] text-am-500">from {who}</div>
    </div>
  );
}
