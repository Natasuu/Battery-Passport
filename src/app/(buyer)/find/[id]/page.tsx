import { Suspense } from "react";
import { BatteryDetail } from "./BatteryDetail";

async function Resolve({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BatteryDetail id={id} />;
}

export default function BatteryPage({ params }: PageProps<"/find/[id]">) {
  return (
    <Suspense fallback={null}>
      <Resolve params={params} />
    </Suspense>
  );
}
