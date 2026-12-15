import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { BackLink } from "@/components/ui/mobile";
import { todayISO } from "@/lib/format";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Importar plan" };

export default function ImportPage() {
  return (
    <>
      <BackLink href="/calendario" label="Calendario" />
      <PageHeader
        title="Importar plan"
        description="Pega tu plan de contenido y revisa la vista previa antes de crear las publicaciones."
      />
      <ImportForm today={todayISO()} />
    </>
  );
}
