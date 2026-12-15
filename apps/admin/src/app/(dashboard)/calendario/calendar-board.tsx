"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, GripVertical, Lightbulb, Paperclip, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DEFAULT_TIME, byTime, contentStatus, dayLabel, formatTime, pillarLabel, type ContentPost } from "@/lib/content";
import { cn } from "@/lib/utils";
import { movePost } from "./actions";
import { FormatTag, NetworkIcons, TONE_BAR, isOverdue } from "./calendar-ui";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const DRAG_TYPE = "application/x-content-post";
const IDEAS = "ideas";

type Day = { iso: string; day: number; inMonth: boolean };
type Move = { id: string; date: string | null };

/**
 * Cuadrícula del mes + banco de ideas, con arrastrar y soltar (escritorio):
 * mover entre días, llevar una idea a un día o devolver una publicación al banco.
 * El cambio se ve al instante y se guarda en segundo plano; si falla, vuelve a su sitio.
 */
export function CalendarBoard({
  weeks,
  posts,
  today,
  children,
}: {
  weeks: Day[][];
  /** Programadas en el rango de la cuadrícula + ideas sin fecha */
  posts: ContentPost[];
  today: string;
  /** Lo que va entre la cuadrícula y el banco de ideas (agenda móvil y leyenda) */
  children?: React.ReactNode;
}) {
  const [list, applyMove] = useOptimistic(posts, (current, { id, date }: Move) =>
    current.map((p) =>
      p.id !== id
        ? p
        : {
            ...p,
            scheduled_date: date,
            scheduled_time: date && !p.scheduled_time ? `${DEFAULT_TIME}:00` : p.scheduled_time,
            status: !date && p.status === "programado" ? "produccion" : p.status,
          },
    ),
  );
  const [, startTransition] = useTransition();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, ContentPost[]>();
    for (const p of list) if (p.scheduled_date) map.set(p.scheduled_date, [...(map.get(p.scheduled_date) ?? []), p]);
    for (const l of map.values()) l.sort(byTime);
    return map;
  }, [list]);
  const backlog = list.filter((p) => !p.scheduled_date);

  function drop(target: string, e: React.DragEvent) {
    e.preventDefault();
    setOver(null);
    setDragging(null);
    const id = e.dataTransfer.getData(DRAG_TYPE);
    const post = list.find((p) => p.id === id);
    const date = target === IDEAS ? null : target;
    if (!post || post.scheduled_date === date) return;
    setError(null);
    startTransition(async () => {
      applyMove({ id, date });
      const res = await movePost(id, date);
      if (res.error) setError(res.error);
    });
  }

  /** Props de una zona donde se puede soltar (un día o el banco de ideas) */
  const dropZone = (target: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (over !== target) setOver(target);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === target ? null : o));
    },
    onDrop: (e: React.DragEvent) => drop(target, e),
  });

  /** Props para arrastrar una publicación (las publicadas se quedan quietas) */
  const draggable = (p: ContentPost) =>
    p.status === "publicado"
      ? { draggable: false }
      : {
          draggable: true,
          onDragStart: (e: React.DragEvent) => {
            e.dataTransfer.clearData();
            e.dataTransfer.setData(DRAG_TYPE, p.id);
            e.dataTransfer.effectAllowed = "move";
            setDragging(p.id);
          },
          onDragEnd: () => {
            setDragging(null);
            setOver(null);
          },
        };

  return (
    <>
      {error && (
        <p role="alert" className="mb-3 flex items-center gap-2 rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
          <AlertCircle aria-hidden className="size-4 shrink-0" />
          {error}
        </p>
      )}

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
                <div
                  key={d.iso}
                  {...dropZone(d.iso)}
                  className={cn(
                    "group relative min-h-32 p-1.5 transition-colors",
                    !d.inMonth && "bg-muted/30",
                    over === d.iso && "bg-primary/8 ring-2 ring-primary/40 ring-inset",
                  )}
                >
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
                        <PostChip post={p} today={today} dragging={dragging === p.id} {...draggable(p)} />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 hidden text-xs text-muted-foreground md:block">
        Arrastra una publicación a otro día para moverla (conserva la hora), o al banco de ideas para quitarle la fecha.
      </p>

      {children}

      <div {...dropZone(IDEAS)} className="mt-8 scroll-mt-24 rounded-2xl" id="ideas">
        <Card
          title="Banco de ideas"
          icon={Lightbulb}
          className={cn("transition-colors", over === IDEAS && "bg-primary/5 ring-2 ring-primary/40")}
          info="Ideas sin fecha. Arrastra una a un día del calendario para programarla, o ábrela y ponle fecha."
          action={<Link href="/calendario/nuevo" className="text-sm text-brand hover:underline">Añadir idea</Link>}
        >
          {backlog.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {over === IDEAS
                ? "Suéltala aquí para quitarle la fecha."
                : "Sin ideas guardadas. Anota aquí lo que se te ocurra, aunque sea una línea."}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {backlog.map((p) => (
                <li key={p.id} className={cn(dragging === p.id && "opacity-40")}>
                  <Link
                    href={`/calendario/${p.id}`}
                    {...draggable(p)}
                    className="group/idea flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand md:cursor-grab md:active:cursor-grabbing"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <GripVertical aria-hidden className="hidden size-4 shrink-0 text-muted-foreground/50 group-hover/idea:text-muted-foreground md:block" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.title}</span>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <FormatTag format={p.format} />
                          {pillarLabel(p.pillar) && ` · ${pillarLabel(p.pillar)}`}
                        </span>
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
      </div>
    </>
  );
}

/** Chip compacto para la cuadrícula del mes */
function PostChip({
  post: p,
  today,
  dragging,
  ...drag
}: { post: ContentPost; today: string; dragging: boolean } & React.ComponentProps<"a">) {
  const st = contentStatus(p.status);
  const late = isOverdue(p, today);
  return (
    <Link
      href={`/calendario/${p.id}`}
      {...drag}
      className={cn(
        "block rounded-md border-l-[3px] bg-muted/60 px-1.5 py-1 text-xs transition-[background-color,opacity] hover:bg-accent",
        TONE_BAR[st.tone],
        p.status === "publicado" ? "text-muted-foreground" : "cursor-grab active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
        <FormatTag format={p.format} compact />
        {late && <AlertCircle aria-label="Atrasada" className="size-3 text-destructive" />}
        <span className="truncate tabular-nums">{formatTime(p.scheduled_time) ?? "Sin hora"}</span>
        {!!p.media_count && (
          <span className="inline-flex shrink-0 items-center" title={`${p.media_count} archivo${p.media_count === 1 ? "" : "s"} en Drive`}>
            <Paperclip aria-hidden className="size-3" />
            <span className="sr-only">{p.media_count} archivos en Drive</span>
          </span>
        )}
        <NetworkIcons network={p.network} className="ml-auto" />
      </span>
      <span className="line-clamp-2 leading-snug font-medium">{p.title}</span>
      <span className="sr-only">{st.label}</span>
    </Link>
  );
}
