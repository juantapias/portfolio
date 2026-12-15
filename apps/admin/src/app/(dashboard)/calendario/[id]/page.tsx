import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { BackLink } from "@/components/ui/mobile";
import { contentStatus, dayLabel, formatTime, type ContentPost } from "@/lib/content";
import { PostForm } from "../post-form";
import { deletePost } from "../actions";

export async function generateMetadata({ params }: PageProps<"/calendario/[id]">): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("content_posts").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Publicación" };
}

export default async function PostPage({ params }: PageProps<"/calendario/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("content_posts").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const post = data as ContentPost;
  const st = contentStatus(post.status);
  const month = post.scheduled_date?.slice(0, 7);
  const when = post.scheduled_date
    ? [dayLabel(post.scheduled_date, { year: true }), formatTime(post.scheduled_time)].filter(Boolean).join(" · ")
    : "Banco de ideas (sin fecha)";

  return (
    <>
      <BackLink href={month ? `/calendario?mes=${month}` : "/calendario#ideas"} label="Calendario" />
      <PageHeader
        title={post.title}
        description={when}
        actions={
          <>
            <Badge tone={st.tone}>{st.label}</Badge>
            {post.published_url && (
              <a href={post.published_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-sm text-brand">
                Ver publicación
                <ArrowUpRight aria-hidden className="size-3.5" />
              </a>
            )}
          </>
        }
      />
      <PostForm post={post} />

      <Card title="Zona de peligro" className="mt-10">
        <form action={deletePost} className="flex flex-wrap items-center justify-between gap-3">
          <input type="hidden" name="id" value={post.id} />
          <input type="hidden" name="month" value={month ?? ""} />
          <p className="text-sm text-muted-foreground">Elimina esta publicación del calendario. No toca nada en Instagram ni TikTok.</p>
          <ConfirmButton variant="danger" message="¿Eliminar esta publicación del calendario?">Eliminar</ConfirmButton>
        </form>
      </Card>
    </>
  );
}
