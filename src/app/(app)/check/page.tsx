import { PageHeader } from "@/components/ui";
import { ScopeCheck } from "@/components/ScopeCheck";

export default function CheckPage() {
  return (
    <>
      <PageHeader eyebrow="Scope check" title="Do I need a battery passport?">
        A few questions about your battery. You&apos;ll know if the passport rules apply, and roughly how many fields you need to fill.
      </PageHeader>
      <ScopeCheck mode="check" />
    </>
  );
}
