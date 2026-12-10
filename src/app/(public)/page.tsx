"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Camera, Factory, Mic, ScanLine, Scale, Recycle, ShoppingCart } from "lucide-react";
import { Card } from "@/components/ui";

const PROFILES = [
  { href: "/seller", icon: Factory, title: "I sell batteries", who: "Importer, OEM or supplier" },
  { href: "/find", icon: ShoppingCart, title: "I buy batteries", who: "OEM, installer, fleet" },
  { href: "/scan?as=legitimate", icon: Recycle, title: "I repair or recycle", who: "Repairer, second-life, recycler" },
  { href: "/scan?as=authority", icon: Scale, title: "I am a regulator", who: "Authority or notified body" },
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

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-2">
          <ScanLine className="size-4 text-am-500" strokeWidth={1.75} />
          <h2 className="text-[17px] font-semibold text-am-950">Quick scan</h2>
          <span className="text-[12.5px] text-am-500">No login. Public information only.</span>
        </div>
        <form onSubmit={go} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Passport ID, model or battery name"
            placeholder="Type a passport ID, model or battery name"
            className="h-11 min-w-0 sm:flex-1 rounded-lg border border-am-200 bg-white px-3 text-[14px] outline-none placeholder:text-am-400 focus:border-am-400 focus:ring-2 focus:ring-am-200"
          />
          <div className="flex gap-2">
            <button className="h-11 flex-1 rounded-lg bg-am-900 px-5 text-[13px] font-medium text-white transition-colors hover:bg-am-700 sm:flex-none">Look up</button>
            <Link href="/scan#speak" className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-am-200 bg-white px-3 text-[13px] text-am-800 hover:border-am-300 hover:bg-am-50">
              <Mic className="size-4" strokeWidth={1.75} /> Speak
            </Link>
            <Link href="/scan#camera" className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-am-200 bg-white px-3 text-[13px] text-am-800 hover:border-am-300 hover:bg-am-50">
              <Camera className="size-4" strokeWidth={1.75} /> Camera
            </Link>
          </div>
        </form>
      </Card>

      <section>
        <h2 className="mb-3 text-[13px] font-medium text-am-500">Or continue as</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PROFILES.map((p) => (
            <Link
              key={p.title}
              href={p.href}
              className="group flex flex-col gap-3 rounded-xl border border-am-200 bg-white p-4 transition-colors hover:border-am-300 hover:bg-am-100/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-am-500"
            >
              <span className="grid size-8 place-items-center rounded-lg bg-am-100 text-am-600">
                <p.icon className="size-4" strokeWidth={1.75} />
              </span>
              <span className="flex items-end justify-between gap-2">
                <span>
                  <span className="block text-[14.5px] font-semibold leading-snug text-am-950">{p.title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-am-500">{p.who}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-am-300 transition-colors group-hover:text-am-500" />
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-4 text-[12px] text-am-500">Prototype: profiles stand in for sign-in. Based on Article 77 of Regulation (EU) 2023/1542. Not legal advice.</p>
      </section>
    </div>
  );
}
