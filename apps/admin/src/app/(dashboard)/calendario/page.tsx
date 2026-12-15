import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, Camera, CheckCircle2, ChevronLeft, ChevronRight, Clock, FileDown, Lightbulb, Music2, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/form";
import { Fab } from "@/components/ui/mobile";
import { todayISO } from "@/lib/format";
import {
  CONTENT_STATUSES,
  byTime,
  contentStatus,
  dayLabel,
  formatLabel,
  formatTime,
  monthGrid,
  monthLabel,
  parseMonth,
  pillarLabel,
  shiftMonth,
  type ContentPost,
} from "@/lib/content";
import type { Tone } from "@/lib/crm";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendario" };

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Barra lateral del chip según el estado (el nombre del estado va en texto para lectores de pantalla) */
const TONE_BAR: Record<Tone, string> = {
  neutral: "border-l-muted-foreground/40",
  blue: "border-l-info",
  amber: "border-l-warning",
  violet: "border-l-violet",
  green: "border-l-success",
  red: "border-l-destructive",
};

export default async function CalendarPage({ searchParams }: PageProps<"/calendario">) {
  const today = todayISO();
  const params = await searchParams;
  const { year, month } = parseMonth(params.mes as string | undefined, today);
  const imported = Number(params.importadas ?? NaN);
  const omitted = Number(params.omitidas ?? 0);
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

  const summary = inMonth.length
    ? `${inMonth.length} publicacion${inMonth.length === 1 ? "" : "es"} en el mes · ${published} publicada${published === 1 ? "" : "s"}${overdue ? ` · ${overdue} atrasada${overdue === 1 ? "" : "s"}` : ""}`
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
            {imported === 0 ? "No se importó nada nuevo" : `${imported} publicaci${imported === 1 ? "ón importada" : "ones importadas"}`}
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

      {/* Escritorio: cuadrícula del mes */}
      <div className="hidden overflow-hidden rounded-2xl border border-border bg-card md:block">
        <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-3 py-2">{d}</div>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0].iso} className="grid grid-cols-7 divide-x divide-border border-b border-border last:border-b-0">
            {week.map((d) => {
              const posts = byDay.get(d.iso) ?? [];
              const isToday = d.iso === today;
              return (
                <div key={d.iso} className={cn("group relative min-h-32 p-1.5", !d.inMonth && "bg-muted/30")}>
                  <div className="mb-1 flex items-center justify-between px-1">
                    <span
                      className={cn(
                        "inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums",
                        isToday ? "bg-primary font-semibold text-primary-foreground" : d.inMonth ? "text-foreground" : "text-muted-foreground/60",
                      )}
                    >
                      {d.day}
                    </span>
                    <Link
                      href={`/calendario/nuevo?fecha=${d.iso}`}
                      aria-label={`Programar el ${dayLabel(d.iso)}`}
                      className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-accent hover:text-foreground focus-visible:opacity-100"
                    >
                      <Plus aria-hidden className="size-3.5" />
                    </Link>
                  </div>
                  <ul className="space-y-1">
                    {posts.map((p) => (
                      <li key={p.id}>
                        <PostChip post={p} today={today} />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        ))}
      </div>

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

      <ul aria-label="Estados" className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {CONTENT_STATUSES.map((s) => (
          <li key={s.value} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("h-3 border-l-[3px]", TONE_BAR[s.tone])} />
            {s.label}
          </li>
        ))}
      </ul>

      <Card
        title="Banco de ideas"
        icon={Lightbulb}
        className="mt-8 scroll-mt-24"
        info="Ideas sin fecha. Cuando decidas publicar una, ábrela y ponle fecha."
        action={<Link href="/calendario/nuevo" className="text-sm text-brand hover:underline">Añadir idea</Link>}
      >
        <div id="ideas" />
        {backlog.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin ideas guardadas. Anota aquí lo que se te ocurra, aunque sea una línea.</p>
        ) : (
          <ul className="divide-y divide-border">
            {backlog.map((p) => (
              <li key={p.id}>
                <Link href={`/calendario/${p.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {[formatLabel(p.format), pillarLabel(p.pillar)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <NetworkIcons network={p.network} />
                    <Badge tone={contentStatus(p.status).tone}>{contentStatus(p.status).label}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function NetworkIcons({ network, className }: { network: string; className?: string }) {
  const label = network === "ambas" ? "Instagram y TikTok" : network === "instagram" ? "Instagram" : "TikTok";
  return (
    <span className={cn("inline-flex shrink-0 gap-0.5 text-muted-foreground", className)} title={label}>
      {network !== "tiktok" && <Camera aria-hidden className="size-3.5" />}
      {network !== "instagram" && <Music2 aria-hidden className="size-3.5" />}
      <span className="sr-only">{label}</span>
    </span>
  );
}

function isOverdue(p: ContentPost, today: string) {
  return p.scheduled_date! < today && p.status !== "publicado";
}

/** Chip compacto para la cuadrícula del mes */
function PostChip({ post: p, today }: { post: ContentPost; today: string }) {
  const st = contentStatus(p.status);
  const late = isOverdue(p, today);
  return (
    <Link
      href={`/calendario/${p.id}`}
      className={cn(
        "block rounded-md border-l-[3px] bg-muted/60 px-1.5 py-1 text-xs transition-colors hover:bg-accent",
        TONE_BAR[st.tone],
        p.status === "publicado" && "text-muted-foreground",
      )}
    >
      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
        {late && <AlertCircle aria-label="Atrasada" className="size-3 text-destructive" />}
        <span className="tabular-nums">{formatTime(p.scheduled_time) ?? "Sin hora"}</span>
        <NetworkIcons network={p.network} className="ml-auto" />
      </span>
      <span className="line-clamp-2 leading-snug font-medium">{p.title}</span>
      <span className="sr-only">
        {formatLabel(p.format)} · {st.label}
      </span>
    </Link>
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
          {formatLabel(p.format)}
          <NetworkIcons network={p.network} />
          <Badge tone={st.tone}>{st.label}</Badge>
          {late && <span className="font-medium text-destructive">Atrasada</span>}
        </span>
      </span>
    </Link>
  );
}
