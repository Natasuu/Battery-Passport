"use client";

import { ListChecks, FilePlus2, Inbox, Sparkles } from "lucide-react";
import { usePassports } from "@/lib/store";
import { readiness } from "@/lib/fields";
import { ButtonLink, Card, PageHeader, Soon, cx } from "@/components/ui";
import { PassportTable } from "@/components/PassportTable";

export default function HomePage() {
  const passports = usePassports();
  const published = passports.filter((p) => p.status === "published").length;
  const drafts = passports.length - published;
  const openGaps = passports.reduce((n, p) => n + readiness(p.scope, p.values).missing.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Helio Haus GmbH"
        title="Your passports"
        actions={
          <>
            <ButtonLink href="/check" variant="secondary">
              <ListChecks className="size-3.5" /> Do I need a passport?
            </ButtonLink>
            <ButtonLink href="/passports/new">
              <FilePlus2 className="size-3.5" /> Create a passport
            </ButtonLink>
          </>
        }
      >
        Every battery you place on the EU market, and what each passport still needs. Open one to see it as buyers and authorities will.
      </PageHeader>

      <div className="grid grid-cols-3 gap-3">
        <Stat k="Published" v={published} />
        <Stat k="Drafts" v={drafts} />
        <Stat k="Fields still to add" v={openGaps} warn={openGaps > 0} />
      </div>

      <PassportTable passports={passports} />

      <section className="grid gap-3 md:grid-cols-2">
        <div className="contents">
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
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[13.5px] font-medium text-am-900">
                <Sparkles className="size-4 text-am-400" strokeWidth={1.75} /> Invite your supplier
              </span>
              <Soon />
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-am-500">Let your non-EU manufacturer fill the passport for you. You review and publish.</p>
          </Card>
        </div>
      </section>
    </div>
  );
}

function Stat({ k, v, warn }: { k: string; v: number; warn?: boolean }) {
  return (
    <Card className="px-4 py-3">
      <div className={cx("font-display text-[24px] font-semibold leading-none", warn ? "text-warn" : "text-am-950")}>{v}</div>
      <div className="mt-1.5 text-[12px] text-am-500">{k}</div>
    </Card>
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
