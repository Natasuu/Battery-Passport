import { Suspense } from "react";
import { Scan } from "@/components/m/Scan";

export default function ScanPage() {
  return (
    <Suspense fallback={<div className="m fixed inset-0 bg-black" />}>
      <Scan />
    </Suspense>
  );
}
