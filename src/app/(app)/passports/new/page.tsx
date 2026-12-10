import { PageHeader } from "@/components/ui";
import { ScopeCheck } from "@/components/ScopeCheck";

export default function NewPassportPage() {
  return (
    <>
      <PageHeader eyebrow="New passport" title="Start with the battery">
        First we check that the passport rules apply and which fields you need. Then you can upload a datasheet and we prefill what we can.
      </PageHeader>
      <ScopeCheck mode="create" />
    </>
  );
}
