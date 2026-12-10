"use client";

import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import type { Passport } from "@/lib/store";
import { readiness } from "@/lib/fields";
import { CATEGORY_INFO } from "@/lib/scope";
import { ButtonLink, Card, Progress, StatusPill } from "./ui";

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function PassportTable({ passports }: { passports: Passport[] }) {
  if (!passports.length)
    return (
      <Card className="grid place-items-center px-6 py-14 text-center">
        <FilePlus2 className="size-6 text-am-400" strokeWidth={1.5} />
        <p className="mt-3 text-[14px] font-medium text-am-900">No passports yet</p>
        <p className="mt-1 text-[13px] text-am-500">Start with a scope check, then upload a datasheet.</p>
        <ButtonLink href="/passports/new" className="mt-4">
          Create a passport
        </ButtonLink>
      </Card>
    );

  return (
    <Card className="overflow-hidden">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-am-100 text-[11.5px] text-am-500">
            <th className="px-4 py-2.5 font-medium">Battery</th>
            <th className="px-4 py-2.5 font-medium">Category</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="w-44 px-4 py-2.5 font-medium">Readiness</th>
            <th className="px-4 py-2.5 text-right font-medium">Updated</th>
          </tr>
        </thead>
        <tbody>
          {passports.map((p) => {
            const r = readiness(p.scope, p.values);
            const href = p.status === "published" ? `/passport/${p.id}` : `/passports/${p.id}/edit`;
            return (
              <tr key={p.id} className="border-b border-am-100 last:border-0 hover:bg-am-50">
                <td className="px-4 py-3">
                  <Link href={href} className="font-medium text-am-950 hover:underline">
                    {p.name}
                  </Link>
                  <div className="text-[11.5px] text-am-400">{String(p.values.modelIdentifier ?? p.id)}</div>
                </td>
                <td className="px-4 py-3 text-am-600">{p.scope.category ? CATEGORY_INFO[p.scope.category].short : "—"}</td>
                <td className="px-4 py-3">
                  <StatusPill status={p.status} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Progress pct={r.pct} className="flex-1" />
                    <span className="w-9 text-right tabular-nums text-am-600">{r.pct}%</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-right text-am-500 tabular-nums" suppressHydrationWarning>
                  {fmt(p.updatedAt)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
