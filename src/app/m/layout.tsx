import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { DemoPill } from "@/components/m/Demo";

export const metadata: Metadata = {
  title: "Battery Passport",
  description: "Scan, fill and check EU battery passports.",
  appleWebApp: { capable: true, title: "Passport", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b0d10",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function MobileLayout({ children }: LayoutProps<"/m">) {
  return (
    <div className="m min-h-dvh">
      {children}
      <Suspense>
        <DemoPill />
      </Suspense>
    </div>
  );
}
