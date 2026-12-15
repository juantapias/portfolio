import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { BackLink } from "@/components/ui/mobile";
import { dayLabel } from "@/lib/content";
import { PostForm } from "../post-form";

export async function generateMetadata({ searchParams }: PageProps<"/calendario/nuevo">): Promise<Metadata> {
  return { title: (await searchParams).fecha ? "Programar publicación" : "Nueva idea" };
}

export default async function NewPostPage({ searchParams }: PageProps<"/calendario/nuevo">) {
  const raw = (await searchParams).fecha;
  const date = typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;

  return (
    <>
      <BackLink href={date ? `/calendario?mes=${date.slice(0, 7)}` : "/calendario"} label="Calendario" />
      <PageHeader
        title={date ? "Programar publicación" : "Nueva idea"}
        description={date ? dayLabel(date, { year: true }) : "Sin fecha: queda en el banco de ideas hasta que decidas cuándo publicarla."}
      />
      <PostForm defaultDate={date} />
    </>
  );
}
