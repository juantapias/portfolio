import { Camera, CircleDashed, Clapperboard, GalleryHorizontalEnd, Image, Music2, Radio, type LucideIcon } from "lucide-react";
import { formatLabel, type ContentPost } from "@/lib/content";
import type { Tone } from "@/lib/crm";
import { cn } from "@/lib/utils";

/** Barra lateral del chip según el estado (el nombre del estado va en texto para lectores de pantalla) */
export const TONE_BAR: Record<Tone, string> = {
  neutral: "border-l-muted-foreground/40",
  blue: "border-l-info",
  amber: "border-l-warning",
  violet: "border-l-violet",
  green: "border-l-success",
  red: "border-l-destructive",
};

export function NetworkIcons({ network, className }: { network: string; className?: string }) {
  const label = network === "ambas" ? "Instagram y TikTok" : network === "instagram" ? "Instagram" : "TikTok";
  return (
    <span className={cn("inline-flex shrink-0 gap-0.5 text-muted-foreground", className)} title={label}>
      {network !== "tiktok" && <Camera aria-hidden className="size-3.5" />}
      {network !== "instagram" && <Music2 aria-hidden className="size-3.5" />}
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function isOverdue(p: ContentPost, today: string) {
  return !!p.scheduled_date && p.scheduled_date < today && p.status !== "publicado";
}

/** Identificador del formato: icono + nombre corto (reel, carrusel, historia…) */
export const FORMAT_META: Record<string, { icon: LucideIcon; short: string; className: string }> = {
  reel: { icon: Clapperboard, short: "Reel", className: "text-brand" },
  carrusel: { icon: GalleryHorizontalEnd, short: "Carrusel", className: "text-info" },
  historia: { icon: CircleDashed, short: "Historia", className: "text-violet" },
  post: { icon: Image, short: "Foto", className: "text-success" },
  live: { icon: Radio, short: "Directo", className: "text-destructive" },
};

export function FormatTag({ format, compact = false, className }: { format: string; compact?: boolean; className?: string }) {
  const meta = FORMAT_META[format] ?? FORMAT_META.reel;
  const Icon = meta.icon;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)} title={formatLabel(format)}>
      <Icon aria-hidden className={cn("size-3.5", meta.className)} />
      <span className={cn(compact && "sr-only xl:not-sr-only")}>{meta.short}</span>
    </span>
  );
}
