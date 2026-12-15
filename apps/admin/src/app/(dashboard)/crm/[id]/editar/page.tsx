import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { LeadForm } from "../../lead-form";
import { deleteLead } from "../../actions";
import type { Lead } from "@/lib/types";
import { getTRM } from "@/lib/trm";

export const metadata: Metadata = { title: "Editar lead" };

export default async function EditLeadPage({ params }: PageProps<"/crm/[id]/editar">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("leads").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const lead = data as Lead;
  const trm = await getTRM(); // por si cambias el estado a «Ganado» y registras un cobro en USD

  return (
    <>
      <PageHeader title={`Editar · ${lead.name}`} />
      <LeadForm lead={lead} trm={trm} />

      <Card title="Zona de peligro" className="mt-10">
        <form action={deleteLead} className="flex flex-wrap items-center justify-between gap-3">
          <input type="hidden" name="id" value={lead.id} />
          <p className="text-sm text-muted-foreground">
            Elimina el lead y su historial. Sus presupuestos se conservan, sin cliente asociado.
          </p>
          <ConfirmButton
            variant="danger"
            message="¿Eliminar este lead y todo su historial?"
            description="Se borran sus datos, notas y seguimientos. Esta acción no se puede deshacer."
          >
            Eliminar lead
          </ConfirmButton>
        </form>
      </Card>
    </>
  );
}
