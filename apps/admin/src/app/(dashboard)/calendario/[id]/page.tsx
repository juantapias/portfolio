import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowUpRight, Clapperboard, ListChecks, MessageSquareText, Pencil, Quote, Target, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/form";
import { BackLink } from "@/components/ui/mobile";
import { Markdown } from "@/components/markdown";
import {
  dayLabel,
  formatLabel,
  formatTime,
  networkInfo,
  pendingVariables,
  isStory,
  pillarLabel,
  type ContentPost,
} from "@/lib/content";
import { Checklist, CopyButton, StatusControl } from "./post-controls";
import { MediaCard, MediaCardSkeleton } from "./media-card";

export async function generateMetadata({ params }: PageProps<"/calendario/[id]">): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("content_posts").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Publicación" };
}

/** Resalta las variables {{…}} sin llenar dentro de un texto plano */
function WithVars({ text }: { text: string }) {
  const parts = text.split(/(\{\{[^{}]*\}\})/g);
  return (
    <>
      {parts.map((part, i) =>
        /^\{\{[^{}]*\}\}$/.test(part) ? (
          <mark key={i} className="rounded bg-warning/20 px-0.5 text-foreground">{part}</mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** Tabla simple a partir de filas {columna: valor}; las columnas son la unión de todas las filas */
function KeyTable({ rows }: { rows: Record<string, string>[] }) {
  // La columna de tiempo va primero, como en el guion original
  const isTime = (c: string) => /^(tiempo|time|seg|segundo|min)/i.test(c);
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].sort((a, b) => Number(isTime(b)) - Number(isTime(a)));
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <table className="w-full min-w-md text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            {cols.map((c) => (
              <th key={c} className="py-2 pr-4 font-medium first-letter:uppercase">{c.replace(/_/g, " ")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-border/60 align-top last:border-0">
              {cols.map((c) => (
                <td key={c} className={isTime(c) ? "py-2 pr-4 font-mono text-xs whitespace-nowrap text-muted-foreground" : "py-2 pr-4"}>
                  <WithVars text={r[c] ?? ""} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm break-words">{children}</dd>
    </div>
  );
}

export default async function PostPage({ params }: PageProps<"/calendario/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("content_posts").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const post = data as ContentPost;

  const month = post.scheduled_date?.slice(0, 7);
  const net = networkInfo(post.network);
  const when = post.scheduled_date
    ? [dayLabel(post.scheduled_date, { year: true }), formatTime(post.scheduled_time)].filter(Boolean).join(" · ")
    : "Banco de ideas (sin fecha)";
  const vars = pendingVariables(post);
  const variants = post.hook_variants ?? [];
  const beats = post.beats ?? [];
  const shots = post.shots ?? [];
  const sections = post.other_sections ?? [];
  const checklist = post.checklist ?? [];
  const hashtags = post.hashtags ?? [];
  // Si hay beats, el guion completo es el respaldo; si no, el guion es el contenido principal
  const structured = beats.length > 0 || variants.length > 0;
  const captionFull = [post.caption, hashtags.join(" ")].filter(Boolean).join("\n\n");
  const media = (
    <Suspense fallback={<MediaCardSkeleton />}>
      <MediaCard post={{ id: post.id, drive_folder_id: post.drive_folder_id ?? null }} />
    </Suspense>
  );
  const episode = [post.series, post.episode ? `ep. ${post.episode}` : null].filter(Boolean).join(" · ");

  return (
    <>
      <BackLink href={month ? `/calendario?mes=${month}` : "/calendario#ideas"} label="Calendario" />
      <PageHeader
        title={post.title}
        description={`${when} · ${formatLabel(post.format)} · ${net.short}`}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <StatusControl id={post.id} status={post.status} />
            <Link href={`/calendario/${post.id}/editar`} className={buttonClass("secondary", "h-11 md:h-9")}>
              <Pencil aria-hidden className="size-4" />
              Editar
            </Link>
            {post.published_url && (
              <a href={post.published_url} target="_blank" rel="noreferrer" className={buttonClass("ghost", "h-11 md:h-9")}>
                Ver publicación
                <ArrowUpRight aria-hidden className="size-3.5" />
              </a>
            )}
          </div>
        }
      />

      {vars.length > 0 && post.status !== "publicado" && (
        <div role="note" className="mb-6 flex gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="font-medium">
              {vars.length === 1 ? "Falta llenar 1 variable" : `Faltan llenar ${vars.length} variables`} antes de programarla
            </p>
            <p className="mt-1 text-muted-foreground">{vars.join(", ")}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {post.notes?.trim() && (
            <Card title="Notas">
              <Markdown>{post.notes}</Markdown>
            </Card>
          )}

          {isStory(post.format) && media}

          {(post.hook || variants.length > 0) && (
            <Card title="Gancho" icon={Quote}>
              {post.hook && (
                <p className="font-heading text-xl leading-snug">
                  <WithVars text={post.hook} />
                </p>
              )}
              {variants.filter((v) => !v.principal).length > 0 && (
                <ul className="mt-4 space-y-2 border-t border-border pt-4">
                  {variants
                    .filter((v) => !v.principal)
                    .map((v, i) => (
                      <li key={i} className="text-sm">
                        <span className="text-xs text-muted-foreground">{v.etiqueta}: </span>
                        <WithVars text={v.texto} />
                      </li>
                    ))}
                </ul>
              )}
              {post.hook_notes && <Markdown className="mt-4 text-muted-foreground">{post.hook_notes}</Markdown>}
            </Card>
          )}

          {!isStory(post.format) && media}

          {beats.length > 0 && (
            <Card title={post.duration ? `Guion · ${post.duration}` : "Guion"} icon={Clapperboard}>
              <KeyTable rows={beats} />
              {post.script_notes && <Markdown className="mt-4 text-muted-foreground">{post.script_notes}</Markdown>}
            </Card>
          )}

          {!structured && post.script && (
            <Card title="Guion" icon={Clapperboard}>
              <Markdown>{post.script}</Markdown>
            </Card>
          )}

          {shots.length > 0 && (
            <Card title="Qué grabar" icon={Video}>
              <ul className="list-disc space-y-1.5 pl-5 text-sm marker:text-muted-foreground">
                {shots.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </Card>
          )}

          {sections.map((s, i) => (
            <Card key={i} title={s.titulo}>
              <Markdown>{s.markdown}</Markdown>
              {s.tabla && s.tabla.length > 0 && (
                <div className="mt-4">
                  <KeyTable rows={s.tabla} />
                </div>
              )}
            </Card>
          ))}

          {structured && post.script && (
            <details className="group min-w-0 overflow-hidden rounded-xl border border-border bg-card">
              <summary className="cursor-pointer list-none p-5 text-sm font-medium select-none group-open:border-b group-open:border-border">
                Guion completo (el archivo original)
              </summary>
              <div className="p-5">
                <Markdown>{post.script}</Markdown>
              </div>
            </details>
          )}

          {!post.hook && !post.script && !post.caption && !shots.length && !sections.length && (
            <Card>
              <p className="text-sm text-muted-foreground">
                Todavía no tiene gancho, guion ni caption.{" "}
                <Link href={`/calendario/${post.id}/editar`} className="text-brand hover:underline">Escríbelos</Link>.
              </p>
            </Card>
          )}
        </div>

        <aside className="min-w-0 space-y-6">
          <Card title="Objetivo" icon={Target}>
            <dl className="space-y-3">
              <Fact label="Pedido (CTA)">{post.cta}</Fact>
              <Fact label="Se mide por">{post.measure}</Fact>
              <Fact label="Para quién">{post.audience}</Fact>
              <Fact label="Serie">{episode}</Fact>
              <Fact label="Pilar">{pillarLabel(post.pillar)}</Fact>
              <Fact label="Fórmula">{post.formula}</Fact>
              <Fact label="Duración">{post.duration}</Fact>
              <Fact label="Formato">{post.format_detail}</Fact>
              <Fact label="Referencia">{post.reference}</Fact>
              <Fact label="Archivo">{post.source_file && <code className="text-xs">{post.source_file}</code>}</Fact>
            </dl>
            {!post.cta && !post.measure && !post.pillar && !episode && (
              <p className="text-sm text-muted-foreground">Sin objetivo definido.</p>
            )}
          </Card>

          {checklist.length > 0 && (
            <Card title="Antes de publicar" icon={ListChecks}>
              <Checklist id={post.id} items={checklist} />
            </Card>
          )}

          {(post.caption || hashtags.length > 0) && (
            <Card title="Caption" icon={MessageSquareText} action={<CopyButton text={captionFull} />}>
              {post.caption && (
                <p className="text-sm whitespace-pre-line break-words">
                  <WithVars text={post.caption} />
                </p>
              )}
              {hashtags.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {hashtags.map((h) => (
                    <li key={h} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{h}</li>
                  ))}
                </ul>
              )}
              {post.caption_tiktok && (
                <div className="mt-4 border-t border-border pt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">Caption para TikTok</span>
                    <CopyButton text={post.caption_tiktok} />
                  </div>
                  <p className="text-sm whitespace-pre-line break-words">{post.caption_tiktok}</p>
                </div>
              )}
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
