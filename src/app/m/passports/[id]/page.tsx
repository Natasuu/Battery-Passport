import { Suspense } from "react";
import { PassportOwner } from "@/components/m/PassportOwner";

async function Resolve({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PassportOwner id={id} />;
}

export default function OwnerPage({ params }: PageProps<"/m/passports/[id]">) {
  return (
    <Suspense fallback={<div className="m min-h-dvh" />}>
      <Resolve params={params} />
    </Suspense>
  );
}
