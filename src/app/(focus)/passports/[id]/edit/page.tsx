import { Suspense } from "react";
import { Editor } from "@/components/Editor";

async function Resolve({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Editor id={id} />;
}

export default function EditPage({ params }: PageProps<"/passports/[id]/edit">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-am-50" />}>
      <Resolve params={params} />
    </Suspense>
  );
}
