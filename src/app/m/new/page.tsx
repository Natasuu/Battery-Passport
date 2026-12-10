import { Suspense } from "react";
import { NewPassport } from "@/components/m/NewPassport";

export default function NewPage() {
  return (
    <Suspense fallback={<div className="m min-h-dvh" />}>
      <NewPassport />
    </Suspense>
  );
}
