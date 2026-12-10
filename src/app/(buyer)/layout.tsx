import Link from "next/link";
import { ChevronsUpDown, Star, Inbox } from "lucide-react";
import { Logo } from "@/components/AppShell";
import { Soon } from "@/components/ui";

export default function BuyerLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen bg-am-50">
      <header className="sticky top-0 z-20 border-b border-am-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-2 px-4 sm:gap-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-lg py-1 pr-2 hover:bg-am-100" title="Switch profile">
            <Logo className="size-7" />
            <span className="hidden leading-tight sm:block">
              <span className="block text-[13.5px] font-medium text-am-950">Velo Werk GmbH</span>
              <span className="block text-[11.5px] text-am-500">Buyer · Stuttgart</span>
            </span>
            <ChevronsUpDown className="size-3.5 text-am-400" />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1 text-[13.5px]">
            <Link href="/find" aria-current="page" className="rounded-md bg-am-100 px-2.5 py-1.5 font-medium text-am-950">
              Find batteries
            </Link>
            <span aria-disabled="true" title="Planned, not in the MVP yet" className="hidden cursor-not-allowed items-center gap-1.5 rounded-md px-2.5 py-1.5 text-am-500 sm:inline-flex">
              <Star className="size-3.5" strokeWidth={1.75} /> Watchlist <Soon />
            </span>
            <span aria-disabled="true" title="Planned, not in the MVP yet" className="hidden cursor-not-allowed items-center gap-1.5 rounded-md px-2.5 py-1.5 text-am-500 sm:inline-flex">
              <Inbox className="size-3.5" strokeWidth={1.75} /> My requests <Soon />
            </span>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/scan" className="rounded-md px-2.5 py-1.5 text-[13px] text-am-600 hover:bg-am-100 hover:text-am-950">
              Quick scan
            </Link>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-am-300 text-[12px] font-medium text-am-800">VW</span>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1120px] px-4 py-6 sm:px-6 sm:py-10">{children}</main>
    </div>
  );
}
