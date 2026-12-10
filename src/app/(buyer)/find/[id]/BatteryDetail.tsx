"use client";

import Link from "next/link";
import { ArrowLeft, MessageSquarePlus, Star } from "lucide-react";
import { SAMPLE_BATTERIES } from "@/lib/samples";
import { CATEGORY_INFO } from "@/lib/scope";
import { Badge, Button, Card, Progress, Soon } from "@/components/ui";

export function BatteryDetail({ id }: { id: string }) {
  const b = SAMPLE_BATTERIES.find((x) => x.id.toLowerCase() === id.toLowerCase());

  if (!b)
    return (
      <div className="py-16 text-center">
        <p className="text-[15px] font-medium text-am-900">No battery with this ID</p>
        <Link href="/find" className="mt-2 inline-block text-[13px] text-am-600 underline">
          Back to the catalogue
        </Link>
      </div>
    );

  const gaps = Math.max(0, Math.round((100 - b.readiness) / 4));
  const facts: [string, string][] = [
    ["Category", CATEGORY_INFO[b.category]?.label ?? b.category],
    ["Chemistry", b.chemistry],
    ["Energy", `${b.energyKwh} kWh`],
    ["Mass", `${b.massKg} kg`],
    ["Nominal voltage", b.voltage],
    ["Used in", b.usedIn],
    ["Supplier", `${b.supplier} · ${b.country}`],
  ];

  return (
    <div className="space-y-6">
      <Link href="/find" className="inline-flex items-center gap-1.5 rounded text-[13px] text-am-600 hover:text-am-950">
        <ArrowLeft className="size-3.5" /> All batteries
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <Badge>{b.id}</Badge>
            <Badge>Sample battery</Badge>
          </div>
          <h1 className="text-[24px] font-semibold leading-tight text-am-950 sm:text-[28px]">{b.name}</h1>
          <p className="mt-1 text-[14px] text-am-600">
            {b.supplier} · {b.country}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled title="Planned: add to your watchlist">
            <Star className="size-3.5" /> Watch <Soon />
          </Button>
          <Button disabled title="Planned: ask the supplier for the missing values">
            <MessageSquarePlus className="size-3.5" /> Request missing data <Soon />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_320px]">
        <Card className="p-5 sm:p-6">
          <h2 className="text-[15px] font-semibold text-am-950">Public data</h2>
          <p className="mt-0.5 text-[12.5px] text-am-500">What anyone can see before buying.</p>
          <dl className="mt-4 divide-y divide-am-100">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5 text-[13.5px]">
                <dt className="text-am-500">{k}</dt>
                <dd className="text-right text-am-950">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="h-fit p-5">
          <h2 className="text-[15px] font-semibold text-am-950">Passport readiness</h2>
          {b.needsPassport ? (
            <>
              <div className="mt-3 flex items-center gap-2">
                <Progress pct={b.readiness} className="flex-1" />
                <span className="w-10 text-right text-[13px] tabular-nums text-am-700">{b.readiness}%</span>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-am-600">
                {gaps === 0 ? "The supplier has filled every required field." : `Roughly ${gaps} required ${gaps === 1 ? "field is" : "fields are"} still open. You will be able to ask the supplier for them.`}
              </p>
            </>
          ) : (
            <p className="mt-3 text-[13px] leading-relaxed text-am-600">This type of battery doesn&apos;t need a passport under Article 77.</p>
          )}
        </Card>
      </div>
      <p className="text-[12px] text-am-500">Fictional sample data. Not legal advice.</p>
    </div>
  );
}
