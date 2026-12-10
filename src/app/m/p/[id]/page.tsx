import { Suspense } from "react";
import { PassportPublic } from "@/components/m/PassportPublic";

async function Resolve({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PassportPublic id={id} />;
}

export default function PublicPassportPage({ params }: PageProps<"/m/p/[id]">) {
  return (
    <Suspense fallback={<div className="m min-h-dvh" />}>
      <Resolve params={params} />
    </Suspense>
  );
}
