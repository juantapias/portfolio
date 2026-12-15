import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { BackLink } from "@/components/ui/mobile";
import { todayISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Importar plan" };

export default async function ImportPage() {
  // Para marcar en la vista previa qué filas actualizan una publicación que ya existe
  const supabase = await createClient();
  const { data } = await supabase.from("content_posts").select("external_id").not("external_id", "is", null);
  const existingIds = (data ?? []).map((r) => r.external_id as string);

  return (
    <>
      <BackLink href="/calendario" label="Calendario" />
      <PageHeader
        title="Importar plan"
        description="Sube el archivo del mes o pega tu plan, y revisa la vista previa antes de crear las publicaciones."
      />
      <ImportForm today={todayISO()} existingIds={existingIds} />
    </>
  );
}
