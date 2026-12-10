"use client";

import { Plus, Upload } from "lucide-react";
import { usePassports } from "@/lib/store";
import { Button, ButtonLink, PageHeader, Soon } from "@/components/ui";
import { PassportTable } from "@/components/PassportTable";

export default function PassportsPage() {
  const passports = usePassports();
  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Passports"
        actions={
          <>
            <Button variant="secondary" disabled title="Planned: upload many batteries from a CSV">
              <Upload className="size-3.5" /> Bulk upload <Soon />
            </Button>
            <ButtonLink href="/passports/new">
              <Plus className="size-3.5" /> New passport
            </ButtonLink>
          </>
        }
      >
        Every battery you place on the EU market, with its passport status. Published passports are public through their QR code and show up for buyers.
      </PageHeader>
      <PassportTable passports={passports} />
    </>
  );
}
