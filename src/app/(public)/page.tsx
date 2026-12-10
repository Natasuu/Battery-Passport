"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Camera, Factory, Mic, ScanLine, Scale, Recycle, ShoppingCart } from "lucide-react";
import { Card, cx } from "@/components/ui";

const PROFILES = [
  {
    href: "/seller",
    icon: Factory,
    title: "I sell batteries",
    who: "EU importer, OEM or the supplier you authorise",
    text: "Create passports, close data gaps and publish. You see and edit everything.",
    cta: "Open seller workspace",
    primary: true,
  },
  {
    href: "/find",
    icon: ShoppingCart,
    title: "I buy batteries",
    who: "OEM, installer, distributor or fleet",
    text: "Find batteries that already have a passport. You see the public data before you buy.",
    cta: "Find batteries",
  },
  {
    href: "/scan?as=legitimate",
    icon: Recycle,
    title: "I repair or recycle",
    who: "Legitimate interest: repairer, remanufacturer, second-life or recycler",
    text: "Scan a battery to get composition, dismantling and safety data for your job.",
    cta: "Scan as operator",
  },
  {
    href: "/scan?as=authority",
    icon: Scale,
    title: "I am a regulator",
    who: "Market surveillance, notified body or the Commission",
    text: "Scan a battery to check the full passport, including test reports.",
    cta: "Scan as authority",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [q, setQ] = useState("");

  function go(e: React.FormEvent) {
    e.preventDefault();
    router.push(q.trim() ? `/scan?q=${encodeURIComponent(q.trim())}` : "/scan");
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      <section>
        <h1 className="max-w-2xl text-[28px] font-semibold leading-[1.1] text-am-950 sm:text-[36px]">Digital battery passports, for everyone who touches a battery</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-am-600">
          From 18 February 2027, EV, light-vehicle and industrial batteries over 2 kWh need a passport in the EU. Pick who you are, or scan a battery right now.
        </p>
      </section>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <ScanLine className="size-4 text-am-500" strokeWidth={1.75} />
          <h2 className="text-[15px] font-semibold text-am-950">Quick scan</h2>
          <span className="text-[12.5px] text-am-500">No login. Public information only.</span>
        </div>
        <form onSubmit={go} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Passport ID, model or battery name"
            placeholder="Type a passport ID, model or battery name"
            className="h-10 min-w-0 flex-1 rounded-lg border border-am-200 bg-white px-3 text-[14px] outline-none placeholder:text-am-400 focus:border-am-400 focus:ring-2 focus:ring-am-200"
          />
          <div className="flex gap-2">
            <button className="h-10 flex-1 rounded-lg bg-am-900 px-4 text-[13px] font-medium text-white transition-colors hover:bg-am-700 sm:flex-none">Look up</button>
            <Link href="/scan#speak" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-am-200 bg-white px-3 text-[13px] text-am-800 hover:border-am-300 hover:bg-am-50">
              <Mic className="size-4" strokeWidth={1.75} /> Speak
            </Link>
            <Link href="/scan#camera" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-am-200 bg-white px-3 text-[13px] text-am-800 hover:border-am-300 hover:bg-am-50">
              <Camera className="size-4" strokeWidth={1.75} /> Camera
            </Link>
          </div>
        </form>
      </Card>

      <section>
        <h2 className="mb-3 text-[15px] font-semibold text-am-950">Or continue as</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {PROFILES.map((p) => (
            <Link
              key={p.title}
              href={p.href}
              className={cx(
                "group flex flex-col rounded-xl border p-5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-am-500",
                p.primary ? "border-am-800 bg-am-900 text-white hover:bg-am-800" : "border-am-200 bg-white hover:border-am-300 hover:shadow-[0_4px_16px_-6px_rgba(10,8,12,0.12)]"
              )}
            >
              <span className={cx("grid size-9 place-items-center rounded-lg", p.primary ? "bg-white/10 text-am-200" : "bg-am-100 text-am-600")}>
                <p.icon className="size-[18px]" strokeWidth={1.75} />
              </span>
              <h3 className={cx("mt-4 text-[16px] font-semibold", p.primary ? "text-white" : "text-am-950")}>{p.title}</h3>
              <p className={cx("mt-0.5 text-[12.5px]", p.primary ? "text-am-400" : "text-am-500")}>{p.who}</p>
              <p className={cx("mt-3 text-[13.5px] leading-relaxed", p.primary ? "text-am-300" : "text-am-600")}>{p.text}</p>
              <span className={cx("mt-auto flex items-center gap-1.5 pt-5 text-[13px] font-medium", p.primary ? "text-white" : "text-am-900")}>
                {p.cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-4 text-[12px] text-am-400">Prototype: profiles stand in for sign-in. Based on Article 77 of Regulation (EU) 2023/1542. Not legal advice.</p>
      </section>
    </div>
  );
}
