import Link from "next/link";
import { Logo } from "@/components/AppShell";
import { Soon } from "@/components/ui";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen bg-am-50">
      <header className="border-b border-am-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded text-[14px] font-medium text-am-950">
            <Logo className="size-7" /> Battery Passport
          </Link>
          <nav className="ml-auto flex items-center gap-1 whitespace-nowrap text-[13px]">
            <Link href="/scan" className="rounded-md px-2.5 py-1.5 text-am-600 hover:bg-am-100 hover:text-am-950">
              Quick scan
            </Link>
            <span className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md px-2.5 py-1.5 text-am-500" aria-disabled="true" title="Sign-in is planned">
              Sign in <Soon />
            </span>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">{children}</main>
    </div>
  );
}
