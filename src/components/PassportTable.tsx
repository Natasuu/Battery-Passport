"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import type { Passport } from "@/lib/store";
import { readiness } from "@/lib/fields";
import { CATEGORY_INFO } from "@/lib/scope";
import { ButtonLink, Card, EmptyState, Progress, StatusPill, TableWrap } from "./ui";

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function PassportTable({ passports }: { passports: Passport[] }) {
  const router = useRouter();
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
    <>
    <ul className="space-y-2 md:hidden">
      {passports.map((p) => {
        const r = readiness(p.scope, p.values);
        const href = p.status === "published" ? `/passport/${p.id}` : `/passport/${p.id}?preview=1`;
        const gaps = r.missing.length;
        return (
          <li key={p.id}>
            <Link href={href} className="block rounded-xl border border-am-200 bg-white p-4 shadow-[0_1px_2px_rgba(10,8,12,0.04)] active:bg-am-50">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-am-950">{p.name}</div>
                  <div className="text-[12px] text-am-500">
                    {String(p.values.modelIdentifier ?? p.id)} · {p.scope.category ? CATEGORY_INFO[p.scope.category].short : "—"}
                  </div>
                </div>
                <StatusPill status={p.status} />
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Progress pct={r.pct} className="flex-1" />
                <span className="w-9 text-right text-[12.5px] tabular-nums text-am-600">{r.pct}%</span>
              </div>
              <div className="mt-2 text-[12.5px]">
                {gaps === 0 ? <span className="text-am-500">Complete</span> : <span className="font-medium text-warn">{gaps} {gaps === 1 ? "field" : "fields"} to add</span>}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
    <Card className="hidden overflow-hidden md:block">
      <TableWrap>
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-am-100 text-[11.5px] text-am-500">
            <th className="px-4 py-2.5 font-medium">Battery</th>
            <th className="px-4 py-2.5 font-medium">Category</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="w-44 px-4 py-2.5 font-medium">Readiness</th>
            <th className="px-4 py-2.5 font-medium">Missing</th>
            <th className="px-4 py-2.5 text-right font-medium">Updated</th>
          </tr>
        </thead>
        <tbody>
          {passports.map((p) => {
            const r = readiness(p.scope, p.values);
            const href = p.status === "published" ? `/passport/${p.id}` : `/passport/${p.id}?preview=1`;
            const gaps = r.missing.length;
            return (
              <tr key={p.id} onClick={() => router.push(href)} className="cursor-pointer border-b border-am-100 last:border-0 hover:bg-am-50 focus-within:bg-am-50">
                <td className="px-4 py-3">
                  <Link href={href} className="font-medium text-am-950 hover:underline">
                    {p.name}
                  </Link>
                  <div className="text-[11.5px] text-am-500">{String(p.values.modelIdentifier ?? p.id)}</div>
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
                <td className="px-4 py-3">
                  {gaps === 0 ? (
                    <span className="text-[12.5px] text-am-500">Complete</span>
                  ) : (
                    <Link
                      href={`/passports/${p.id}/edit`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-warn-soft px-2 py-0.5 text-[12px] font-medium text-warn hover:brightness-95"
                    >
                      {gaps} {gaps === 1 ? "field" : "fields"} to add
                    </Link>
                  )}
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
    </>
  );
}
