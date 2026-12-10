import { Suspense } from "react";
import { PassportView } from "@/components/PassportView";

async function Resolve({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PassportView id={id} />;
}

export default function PassportPage({ params }: PageProps<"/passport/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-am-50" />}>
      <Resolve params={params} />
    </Suspense>
  );
}
