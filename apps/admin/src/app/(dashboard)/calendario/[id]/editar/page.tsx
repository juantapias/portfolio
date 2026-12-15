import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { BackLink } from "@/components/ui/mobile";
import type { ContentPost } from "@/lib/content";
import { PostForm } from "../../post-form";
import { deletePost } from "../../actions";

export async function generateMetadata({ params }: PageProps<"/calendario/[id]/editar">): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("content_posts").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ? `Editar: ${data.title}` : "Editar publicación" };
}

export default async function EditPostPage({ params }: PageProps<"/calendario/[id]/editar">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("content_posts").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const post = data as ContentPost;
  const month = post.scheduled_date?.slice(0, 7);

  return (
    <>
      <BackLink href={`/calendario/${post.id}`} label="Publicación" />
      <PageHeader
        title="Editar publicación"
        description={
          post.external_id
            ? "Viene de un plan importado: si lo vuelves a importar, el gancho, el guion y el caption se reemplazan por los del archivo."
            : undefined
        }
      />
      <PostForm post={post} />

      <Card title="Zona de peligro" className="mt-10">
        <form action={deletePost} className="flex flex-wrap items-center justify-between gap-3">
          <input type="hidden" name="id" value={post.id} />
          <input type="hidden" name="month" value={month ?? ""} />
          <p className="text-sm text-muted-foreground">Elimina esta publicación del calendario. No toca nada en Instagram ni TikTok.</p>
          <ConfirmButton
            variant="danger"
            message="¿Eliminar esta publicación del calendario?"
            description="Se borran el guion, el caption y el checklist. No toca nada en Instagram ni TikTok, y los archivos que subiste se quedan en tu Google Drive."
          >
            Eliminar
          </ConfirmButton>
        </form>
      </Card>
    </>
  );
}
