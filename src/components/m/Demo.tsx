"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { Camera, CircleHelp, Flame, Recycle, Send, QrCode, Search, Play, RotateCcw, Check, X, ChevronRight } from "lucide-react";
import { useAiStatus } from "@/lib/ai/client";
import { resetDemo } from "@/lib/store";
import { DEMO_DRAFT, DEMO_FILES, DEMO_SERIAL, setDemo, useDemo } from "@/lib/demo";
import { useClientValue } from "@/lib/useClient";
import { Frame, Spark, TopBar, cx } from "./ui";

type Scene = { t: string; icon: typeof Flame; img: string; title: string; say: string; href: string; tone?: "spark" | "ember" | "charge" };

const ask = (role: string, q: string) => `/m/p/${DEMO_SERIAL}?role=${role}&ask=${encodeURIComponent(q)}`;

/** 2 minutes, 7 scenes. Each button opens the screen with the data already loaded. */
const SCENES: Scene[] = [
  { t: "0:00", icon: CircleHelp, img: "/demo/slides/02-deadline.jpg", title: "Need a passport?", say: "From Feb 2027 every EV, e-bike and big industrial battery needs one. Three taps tell you.", href: "/m/check" },
  { t: "0:10", icon: Camera, img: "/demo/slides/01-problem.jpg", title: "Snap the documents", say: "Label photo and three PDFs. Claude reads them, the battery charges, and the Detective spots that two datasheets disagree.", href: "/m/new?from=demo", tone: "spark" },
  { t: "0:40", icon: Send, img: "/demo/slides/06-ebike.jpg", title: "Chase the gaps", say: "Gaps are grouped by who owns them. Tap one: the Mentor explains it. Ask the test lab, paste the reply: Claude checks what is still missing.", href: `/m/passports/${DEMO_DRAFT}`, tone: "spark" },
  { t: "1:05", icon: QrCode, img: "/demo/slides/03-hero.jpg", title: "Publish + QR", say: "Approve the drafts, publish. The QR on the battery opens the passport.", href: `/m/passports/${DEMO_DRAFT}` },
  { t: "1:15", icon: Flame, img: "/demo/slides/04-firefighter.jpg", title: "Firefighter asks", say: "Same QR, different person. A firefighter gets one big answer, in plain words.", href: ask("fire", "It's burning, what do I use?"), tone: "ember" },
  { t: "1:35", icon: Recycle, img: "/demo/slides/05-recycler.jpg", title: "Recycler asks", say: "A recycler sees restricted data and live health from the battery. Everyone sees only what the law allows.", href: ask("recycle", "How do I take it apart safely?"), tone: "charge" },
  { t: "1:55", icon: Search, img: "/demo/slides/07-buyer.jpg", title: "Buyers find ready batteries", say: "Buyers see who is passport-ready before they order.", href: "/m/find" },
];

export function Demo() {
  const ai = useAiStatus();
  const origin = useClientValue(() => window.location.origin, "");
  const [api, setApi] = useState<boolean | null>(null);
  const [files, setFiles] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setDemo(true);
    fetch(`/api/passports/${DEMO_SERIAL}`, { cache: "no-store" }).then((r) => setApi(r.ok), () => setApi(false));
    Promise.all(DEMO_FILES.map((f) => fetch(f.url, { method: "HEAD" }).then((r) => [f.name, r.ok] as const, () => [f.name, false] as const))).then((x) =>
      setFiles(Object.fromEntries(x))
    );
  }, []);

  const checks = [
    { ok: ai?.live ?? null, label: ai ? (ai.live ? `Claude live · ${ai.model}` : "Claude off: demo answers") : "Claude" },
    { ok: api, label: api === false ? "Passport API off: sample data" : "Passport API + live BMS" },
    { ok: files["battery-label.jpg"] ?? null, label: files["battery-label.jpg"] === false ? "No label photo: PDFs only" : "Label photo" },
  ];

  return (
    <Frame tabs={false}>
      <TopBar back="/m" title="2-minute demo" right={<span className="num rounded-full bg-ink-2 px-2.5 py-1 text-[12px] text-fg-2">2:00</span>} />

      <section className="px-5">
        <div className="flex flex-wrap gap-1.5">
          {checks.map((c) => (
            <span key={c.label} className={cx("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px]", c.ok === null ? "bg-ink-2 text-fg-3" : c.ok ? "bg-charge/12 text-charge" : "bg-review/12 text-review")}>
              {c.ok === null ? <Spark className="size-3" spinning /> : c.ok ? <Check className="size-3" /> : <X className="size-3" />} {c.label}
            </span>
          ))}
        </div>
      </section>

      <ol className="mt-5 grid gap-2.5 px-5">
        {SCENES.map((s, i) => {
          const Icon = s.icon;
          return (
            <li key={s.title} className="m-fade-up" style={{ ["--d" as string]: i }}>
              <Link
                href={s.href}
                className={cx(
                  "m-tile flex gap-3.5 p-4 active:scale-[.98]",
                  s.tone === "spark" && "m-ai-glow"
                )}
              >
                <span className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-ink-3">
                  <Image src={s.img} alt="" fill sizes="64px" className="object-cover" />
                  <span
                    className={cx(
                      "absolute bottom-1 right-1 grid size-6 place-items-center rounded-lg backdrop-blur",
                      s.tone === "ember" ? "bg-ember text-[#140500]" : s.tone === "spark" ? "bg-spark text-[#1f0d06]" : s.tone === "charge" ? "bg-charge text-[#04120c]" : "bg-ink/80 text-fg"
                    )}
                  >
                    <Icon className="size-3.5" strokeWidth={2.2} />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="num text-[11.5px] text-fg-3">{s.t}</span>
                    <span className="text-[15.5px] font-semibold">{s.title}</span>
                    {s.tone === "spark" && <Spark className="size-3.5 text-spark" />}
                  </div>
                  <p className="mt-1 text-[13px] leading-snug text-fg-2">{s.say}</p>
                </div>
                <ChevronRight className="size-5 shrink-0 self-center text-fg-3" />
              </Link>
            </li>
          );
        })}
      </ol>

      <section className="mx-5 mt-6 grid gap-3 rounded-[26px] bg-ink-1 p-5 text-center">
        <div className="text-[13px] text-fg-2">Scan with the phone camera, or from the Scan tab</div>
        <div className="mx-auto rounded-2xl bg-white p-3">{origin && <QRCodeSVG value={`${origin}/m/p/${DEMO_SERIAL}`} size={170} bgColor="#ffffff" fgColor="#0b0d10" level="M" />}</div>
        <div className="num text-[12px] text-fg-3">{DEMO_SERIAL}</div>
      </section>

      <section className="grid grid-cols-2 gap-2 px-5 pb-10 pt-4">
        <button onClick={() => resetDemo()} className="m-btn m-btn-ghost">
          <RotateCcw /> Reset data
        </button>
        <Link href="/m/new?from=demo" className="m-btn m-btn-spark">
          <Play /> Start
        </Link>
      </section>
    </Frame>
  );
}

/** Floating "back to the script" button on every mobile screen while the demo runs. */
export function DemoPill() {
  const on = useDemo();
  const path = usePathname();
  if (!on || path === "/m/demo") return null;
  return (
    <Link
      href="/m/demo"
      className="fixed bottom-[calc(max(env(safe-area-inset-bottom),12px)+92px)] left-3 z-50 flex h-9 items-center gap-1.5 rounded-full border border-spark/40 bg-ink/85 px-3 text-[12px] font-medium text-spark backdrop-blur active:scale-95"
    >
      <Play className="size-3.5" /> Script
    </Link>
  );
}
