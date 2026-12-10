"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { loadPassports } from "@/lib/passportDb";
import type { Passport } from "@/lib/store";
import { Star, MessageSquarePlus } from "lucide-react";
import { SAMPLE_BATTERIES } from "@/lib/samples";
import { CATEGORY_INFO } from "@/lib/scope";
import type { Category } from "@/lib/fields";
import { Badge, Card, EmptyState, PageHeader, Progress, Soon, TableWrap, cx } from "@/components/ui";

const FILTERS: (Category | "All")[] = ["All", "EV", "LMT", "Industrial"];

export default function FindPage() {
  const router = useRouter();
  const [f, setF] = useState<Category | "All">("All");
  const rows = SAMPLE_BATTERIES.filter((b) => b.needsPassport && (f === "All" || b.category === f));
  // Published passports from the database, as the public sees them.
  const [live, setLive] = useState<Passport[]>([]);
  useEffect(() => {
    loadPassports("public").then(setLive, () => setLive([]));
  }, []);
  const liveRows = live.filter((p) => f === "All" || p.scope.category === f);
  return (
    <>
      <PageHeader eyebrow="Buyer preview" title="Find passport-ready batteries">
        Sample batteries from fictional suppliers. In the full product, buyers filter, compare and request missing data here.
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((x) => (
          <button
            key={x}
            onClick={() => setF(x)}
            className={cx("h-8 rounded-full border px-3 text-[13px] transition-colors", f === x ? "border-am-800 bg-am-900 text-white" : "border-am-200 bg-white text-am-700 hover:border-am-300")}
          >
            {x === "All" ? "All" : CATEGORY_INFO[x].short}
          </button>
        ))}
        <span className="ml-auto text-[12.5px] tabular-nums text-am-500">{rows.length + liveRows.length} batteries</span>
      </div>

      {rows.length + liveRows.length === 0 ? (
        <EmptyState title="No batteries in this category yet">Try another filter. Suppliers appear here once they publish a passport.</EmptyState>
      ) : (
      <>
      <ul className="space-y-2 md:hidden">
        {liveRows.map((p) => (
          <li key={p.id}>
            <Link href={`/passport/${p.id}`} className="block rounded-xl border border-am-200 bg-white p-4">
              <div className="font-medium text-am-950">{p.name}</div>
              <div className="text-[12px] text-am-500">{String(p.values.manufacturerName ?? "—")} · Published passport</div>
              <div className="mt-3 flex items-center gap-2">
                <Progress pct={100} className="flex-1" />
                <span className="w-9 text-right text-[12.5px] tabular-nums text-am-600">100%</span>
              </div>
            </Link>
          </li>
        ))}
        {rows.map((b) => (
          <li key={b.id}>
          <Link href={`/find/${b.id}`} className="block rounded-xl border border-am-200 bg-white p-4 active:bg-am-50">
            <div className="font-medium text-am-950">{b.name}</div>
            <div className="text-[12px] text-am-500">
              {b.supplier} · {b.country} · {b.usedIn}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge>{b.chemistry}</Badge>
              <Badge>{b.energyKwh} kWh</Badge>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Progress pct={b.readiness} className="flex-1" />
              <span className="w-9 text-right text-[12.5px] tabular-nums text-am-600">{b.readiness}%</span>
            </div>
          </Link>
          </li>
        ))}
      </ul>
      <Card className="hidden overflow-hidden md:block">
        <TableWrap>
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-am-100 text-[11.5px] text-am-500">
              <th className="px-4 py-2.5 font-medium">Battery</th>
              <th className="px-4 py-2.5 font-medium">Supplier</th>
              <th className="px-4 py-2.5 font-medium">Chemistry</th>
              <th className="px-4 py-2.5 font-medium">Energy</th>
              <th className="w-44 px-4 py-2.5 font-medium">Passport readiness</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {liveRows.map((p) => (
              <tr key={p.id} className="border-b border-am-100 hover:bg-am-50">
                <td className="px-4 py-3">
                  <Link href={`/passport/${p.id}`} className="font-medium text-am-950 hover:underline">
                    {p.name}
                  </Link>
                  <div className="text-[11.5px] text-am-500">
                    {String(p.values.modelIdentifier ?? p.id)} · Published passport
                  </div>
                </td>
                <td className="px-4 py-3 text-am-700">{String(p.values.manufacturerName ?? "—")}</td>
                <td className="px-4 py-3">{p.values.batteryChemistry ? <Badge>{String(p.values.batteryChemistry)}</Badge> : "—"}</td>
                <td className="px-4 py-3 tabular-nums text-am-700">{p.scope.energyKwh ?? "—"} kWh</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Progress pct={100} className="flex-1" />
                    <span className="w-9 text-right tabular-nums text-am-600">100%</span>
                  </div>
                </td>
                <td className="px-4 py-3" />
              </tr>
            ))}
            {rows.map((b) => (
              <tr key={b.id} onClick={() => router.push(`/find/${b.id}`)} className="cursor-pointer border-b border-am-100 last:border-0 hover:bg-am-50 focus-within:bg-am-50">
                <td className="px-4 py-3">
                  <Link href={`/find/${b.id}`} className="font-medium text-am-950 hover:underline">
                    {b.name}
                  </Link>
                  <div className="text-[11.5px] text-am-500">
                    {b.id} · {b.usedIn}
                  </div>
                </td>
                <td className="px-4 py-3 text-am-700">
                  {b.supplier} <span className="text-am-400">· {b.country}</span>
                </td>
                <td className="px-4 py-3">
                  <Badge>{b.chemistry}</Badge>
                </td>
                <td className="px-4 py-3 tabular-nums text-am-700">{b.energyKwh} kWh</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Progress pct={b.readiness} className="flex-1" />
                    <span className="w-9 text-right tabular-nums text-am-600">{b.readiness}%</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1 text-am-400">
                    <span role="img" aria-label="Request missing data (planned)" title="Request missing data (planned)" className="grid size-7 place-items-center rounded-md">
                      <MessageSquarePlus className="size-4" strokeWidth={1.75} />
                    </span>
                    <span role="img" aria-label="Add to watchlist (planned)" title="Add to watchlist (planned)" className="grid size-7 place-items-center rounded-md">
                      <Star className="size-4" strokeWidth={1.75} />
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </TableWrap>
      </Card>
      </>
      )}
      <p className="mt-3 flex items-center gap-2 text-[12px] text-am-500">
        Requesting data, watchlist and compare are planned <Soon />
      </p>
    </>
  );
}
