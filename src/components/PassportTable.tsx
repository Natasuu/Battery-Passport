"use client";

import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import type { Passport } from "@/lib/store";
import { readiness } from "@/lib/fields";
import { CATEGORY_INFO } from "@/lib/scope";
import { ButtonLink, Card, EmptyState, Progress, StatusPill, TableWrap } from "./ui";

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function PassportTable({ passports }: { passports: Passport[] }) {
  if (!passports.length)
    return (
      <EmptyState
        icon={<FilePlus2 className="size-6" strokeWidth={1.5} />}
        title="No passports yet"
        action={<ButtonLink href="/passports/new">Create a passport</ButtonLink>}
      >
        Start with a scope check, then upload a datasheet.
      </EmptyState>
    );

  return (
    <Card className="overflow-hidden">
      <TableWrap>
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
              <tr key={p.id} className="border-b border-am-100 last:border-0 hover:bg-am-50 focus-within:bg-am-50">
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
      </TableWrap>
    </Card>
  );
}
