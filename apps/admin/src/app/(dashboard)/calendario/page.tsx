import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, FileDown, Lightbulb, Paperclip, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/form";
import { Fab } from "@/components/ui/mobile";
import { todayISO } from "@/lib/format";
import {
  CONTENT_STATUSES,
  byTime,
  contentStatus,
  dayLabel,
  formatTime,
  monthGrid,
  monthLabel,
  parseMonth,
  shiftMonth,
  type ContentPost,
} from "@/lib/content";
import { cn } from "@/lib/utils";
import { CalendarBoard } from "./calendar-board";
import { FORMAT_META, FormatTag, NetworkIcons, TONE_BAR, isOverdue } from "./calendar-ui";

export const metadata: Metadata = { title: "Calendario" };

export default async function CalendarPage({ searchParams }: PageProps<"/calendario">) {
  const today = todayISO();
  const params = await searchParams;
  const { year, month } = parseMonth(params.mes as string | undefined, today);
  const imported = Number(params.importadas ?? NaN);
  const omitted = Number(params.omitidas ?? 0);
  const updated = Number(params.actualizadas ?? 0);
  const weeks = monthGrid(year, month);
  const from = weeks[0][0].iso;
  const to = weeks.at(-1)![6].iso;
  const thisMonth = `${year}-${String(month).padStart(2, "0")}`;

  const supabase = await createClient();
  const [{ data: scheduled, error }, { data: ideas }] = await Promise.all([
    supabase.from("content_posts").select("*").gte("scheduled_date", from).lte("scheduled_date", to),
    supabase.from("content_posts").select("*").is("scheduled_date", null).order("created_at", { ascending: false }),
  ]);

  const byDay = new Map<string, ContentPost[]>();
  for (const p of (scheduled ?? []) as ContentPost[]) {
    byDay.set(p.scheduled_date!, [...(byDay.get(p.scheduled_date!) ?? []), p]);
  }
  for (const list of byDay.values()) list.sort(byTime);

  const inMonth = ((scheduled ?? []) as ContentPost[]).filter((p) => p.scheduled_date!.startsWith(thisMonth));
  const published = inMonth.filter((p) => p.status === "publicado").length;
  const overdue = inMonth.filter((p) => p.scheduled_date! < today && p.status !== "publicado").length;
  const backlog = (ideas ?? []) as ContentPost[];
  // Móvil: agenda con los días del mes que tienen algo (y hoy, si cae en el mes)
  const agendaDays = weeks
    .flat()
    .filter((d) => d.inMonth && (byDay.has(d.iso) || d.iso === today));

  const stories = inMonth.filter((p) => p.format === "historia").length;
  const feed = inMonth.length - stories;
  const summary = inMonth.length
    ? `${feed} publicaci${feed === 1 ? "ón" : "ones"}${stories ? ` y ${stories} historia${stories === 1 ? "" : "s"}` : ""} en el mes · ${published} publicada${published === 1 ? "" : "s"}${overdue ? ` · ${overdue} atrasada${overdue === 1 ? "" : "s"}` : ""}`
    : "Planifica qué publicas en Instagram y TikTok, y cuándo.";

  return (
    <>
      <PageHeader
        eyebrow="Marketing"
        title="Calendario de contenido"
        description={summary}
        actions={
          <>
            <Link href="/calendario/importar" className={buttonClass("secondary")}>
              <FileDown aria-hidden className="size-4" />
              Importar plan
            </Link>
            <Link href="/calendario/nuevo" className={buttonClass("secondary")}>
              <Lightbulb aria-hidden className="size-4" />
              Nueva idea
            </Link>
            <Link href={`/calendario/nuevo?fecha=${thisMonth === today.slice(0, 7) ? today : `${thisMonth}-01`}`} className={buttonClass("primary", "hidden md:inline-flex")}>
              <Plus aria-hidden className="size-4" />
              Programar publicación
            </Link>
          </>
        }
      />
      <Fab href={`/calendario/nuevo?fecha=${today}`} label="Programar" icon={Plus} />

      {error && <p className="mb-4 text-sm text-destructive">{error.message}</p>}
      {Number.isFinite(imported) && (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-xl bg-success/10 px-3.5 py-2.5 text-sm">
          <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          <span>
            {imported === 0 && updated === 0
              ? "No se importó nada nuevo"
              : [
                  imported > 0 && `${imported} publicaci${imported === 1 ? "ón nueva" : "ones nuevas"}`,
                  updated > 0 && `${updated} actualizada${updated === 1 ? "" : "s"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
            {omitted > 0 && ` · ${omitted} ya existía${omitted === 1 ? "" : "n"} y no se duplic${omitted === 1 ? "ó" : "aron"}`}.
          </span>
        </p>
      )}

      <nav aria-label="Cambiar de mes" className="mb-4 flex items-center gap-2">
        <Link href={`/calendario?mes=${shiftMonth(year, month, -1)}`} className={buttonClass("ghost", "size-10 p-0 md:size-9")} aria-label="Mes anterior">
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <h2 className="min-w-40 text-center font-heading text-xl" aria-live="polite">{monthLabel(year, month)}</h2>
        <Link href={`/calendario?mes=${shiftMonth(year, month, 1)}`} className={buttonClass("ghost", "size-10 p-0 md:size-9")} aria-label="Mes siguiente">
          <ChevronRight aria-hidden className="size-5" />
        </Link>
        {thisMonth !== today.slice(0, 7) && (
          <Link href="/calendario" className={buttonClass("secondary", "ml-1 h-9")}>Hoy</Link>
        )}
      </nav>

      <CalendarBoard weeks={weeks} posts={[...((scheduled ?? []) as ContentPost[]), ...backlog]} today={today}>
      {/* Móvil: agenda del mes */}
      <div className="md:hidden">
        {agendaDays.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nada programado en {monthLabel(year, month).toLowerCase()}.
          </p>
        ) : (
          <ol className="space-y-5">
            {agendaDays.map((d) => (
              <li key={d.iso}>
                <h3 className={cn("mb-2 text-sm font-medium", d.iso === today ? "text-brand" : "text-muted-foreground")}>
                  {d.iso === today ? "Hoy · " : ""}
                  {dayLabel(d.iso)}
                </h3>
                {byDay.has(d.iso) ? (
                  <ul className="space-y-2">
                    {byDay.get(d.iso)!.map((p) => (
                      <li key={p.id}>
                        <PostRow post={p} today={today} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Link href={`/calendario/nuevo?fecha=${d.iso}`} className="flex items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
                    <Plus aria-hidden className="size-4" />
                    Nada para hoy. Programa algo
                  </Link>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-xs text-muted-foreground">
        <ul aria-label="Formatos" className="flex flex-wrap gap-x-4 gap-y-1.5">
          {Object.keys(FORMAT_META).map((f) => (
            <li key={f}>
              <FormatTag format={f} />
            </li>
          ))}
        </ul>
        <ul aria-label="Estados" className="flex flex-wrap gap-x-4 gap-y-1.5">
          {CONTENT_STATUSES.map((s) => (
            <li key={s.value} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("h-3 border-l-[3px]", TONE_BAR[s.tone])} />
              {s.label}
            </li>
          ))}
        </ul>
      </div>

      </CalendarBoard>
    </>
  );
}

/** Fila de la agenda (móvil) */
function PostRow({ post: p, today }: { post: ContentPost; today: string }) {
  const st = contentStatus(p.status);
  const late = isOverdue(p, today);
  return (
    <Link
      href={`/calendario/${p.id}`}
      className={cn("pressable flex items-start gap-3 rounded-2xl border border-l-4 border-border bg-card px-4 py-3", TONE_BAR[st.tone])}
    >
      <span className="w-16 shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums">
        <Clock aria-hidden className="mb-0.5 size-3.5" />
        {formatTime(p.scheduled_time) ?? "Sin hora"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{p.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <FormatTag format={p.format} className="font-medium text-foreground" />
          <NetworkIcons network={p.network} />
          {!!p.media_count && (
            <span className="inline-flex items-center gap-0.5" title="Archivos en Drive">
              <Paperclip aria-hidden className="size-3.5" />
              {p.media_count}
            </span>
          )}
          <Badge tone={st.tone}>{st.label}</Badge>
          {late && <span className="font-medium text-destructive">Atrasada</span>}
        </span>
      </span>
    </Link>
  );
}
