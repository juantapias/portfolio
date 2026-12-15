import type { Tone } from "./crm";

/** Calendario de contenido: catálogos, tipos y utilidades de fechas (hora de Colombia). */

export const CONTENT_NETWORKS = [
  { value: "ambas", label: "Instagram + TikTok", short: "IG + TT" },
  { value: "instagram", label: "Instagram", short: "IG" },
  { value: "tiktok", label: "TikTok", short: "TT" },
] as const;

export const CONTENT_FORMATS = [
  { value: "reel", label: "Reel / video" },
  { value: "carrusel", label: "Carrusel" },
  { value: "historia", label: "Historias" },
  { value: "post", label: "Foto" },
  { value: "live", label: "Directo" },
] as const;

/** Pilares del plan semanal: qué trabajo hace cada pieza */
export const CONTENT_PILLARS = [
  { value: "ensenar", label: "Enseñar", hint: "Un arreglo concreto que el público pueda aplicar" },
  { value: "prueba", label: "Prueba", hint: "Resultados, números reales, antes/después" },
  { value: "oferta", label: "Oferta", hint: "Cómo trabajas y cómo contratarte" },
  { value: "opinion", label: "Opinión", hint: "Una postura que genere conversación" },
  { value: "historia", label: "Historia", hint: "Lo que te pasó: clientes, errores, aprendizajes" },
] as const;

export const CONTENT_STATUSES: { value: ContentStatus; label: string; tone: Tone }[] = [
  { value: "idea", label: "Idea", tone: "neutral" },
  { value: "guion", label: "Guion", tone: "blue" },
  { value: "produccion", label: "En producción", tone: "amber" },
  { value: "programado", label: "Programado", tone: "violet" },
  { value: "publicado", label: "Publicado", tone: "green" },
];

export type ContentNetwork = (typeof CONTENT_NETWORKS)[number]["value"];
export type ContentFormat = (typeof CONTENT_FORMATS)[number]["value"];
export type ContentPillar = (typeof CONTENT_PILLARS)[number]["value"];
export type ContentStatus = "idea" | "guion" | "produccion" | "programado" | "publicado";

export interface ContentPost {
  id: string;
  created_at: string;
  updated_at: string;
  title: string;
  network: ContentNetwork;
  format: ContentFormat;
  pillar: ContentPillar | null;
  status: ContentStatus;
  /** YYYY-MM-DD (Colombia) */
  scheduled_date: string | null;
  /** HH:MM:SS */
  scheduled_time: string | null;
  hook: string | null;
  script: string | null;
  caption: string | null;
  published_url: string | null;

  // Esquema de publicaciones (importado). Todo opcional en las creadas a mano
  external_id: string | null;
  source_file: string | null;
  timezone: string;
  series: string | null;
  episode: number | null;
  format_detail: string | null;
  formula: string | null;
  duration: string | null;
  duration_sec: number | null;
  cta: string | null;
  measure: string | null;
  audience: string | null;
  reference: string | null;
  notes: string | null;
  hook_variants: HookVariant[];
  hook_notes: string | null;
  beats: Record<string, string>[];
  script_notes: string | null;
  shots: string[];
  other_sections: { titulo: string; markdown: string; tabla?: Record<string, string>[] }[];
  hashtags: string[];
  checklist: ChecklistItem[];
  caption_tiktok: string | null;
  raw: Record<string, unknown> | null;
  /** Recordatorios ya enviados para «AAAA-MM-DD HH:MM» (se repiten si cambia el horario) */
  reminded_for?: string | null;
  followup_for?: string | null;
  /** Carpeta de la publicación en Google Drive y cuántos archivos tiene */
  drive_folder_id?: string | null;
  media_count?: number;
}

export interface HookVariant {
  etiqueta: string;
  principal: boolean;
  texto: string;
}

export interface ChecklistItem {
  tarea: string;
  hecho: boolean;
}

/** Variables sin llenar del guion: «{{gimnasio}}», «{{n}}»… (sin repetir) */
export function pendingVariables(p: Partial<Pick<ContentPost, "title" | "hook" | "caption" | "script" | "beats" | "hook_variants">>) {
  const text = [
    p.title,
    p.hook,
    p.caption,
    p.script,
    ...(p.beats ?? []).flatMap((b) => Object.values(b)),
    ...(p.hook_variants ?? []).map((v) => v.texto),
  ].join("\n");
  return [...new Set(text.match(/\{\{[^{}]*\}\}/g) ?? [])];
}

/** Formatos que no son historias (reel, carrusel, foto, directo): «posts» */
export const isStory = (format: string) => format === "historia";

const FORMAT_NOUNS: Record<string, [string, string]> = {
  reel: ["reel", "reels"],
  carrusel: ["carrusel", "carruseles"],
  historia: ["historia", "historias"],
  post: ["foto", "fotos"],
  live: ["directo", "directos"],
};

/** «1 reel», «2 carruseles», «3 historias» */
export function countFormat(format: string, n: number) {
  const [one, many] = FORMAT_NOUNS[format] ?? [format, format];
  return `${n} ${n === 1 ? one : many}`;
}

/** Une con comas y «y»: ["a","b","c"] → "a, b y c" */
export const joinList = (items: string[]) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;

/** Orden de los estados, para no retroceder uno al reimportar */
export const statusRank = (s: string) => CONTENT_STATUSES.findIndex((x) => x.value === s);

const find = <T extends { value: string }>(list: readonly T[], value: string | null | undefined) =>
  list.find((x) => x.value === value);

export const networkInfo = (v: string) => find(CONTENT_NETWORKS, v) ?? CONTENT_NETWORKS[0];
export const formatLabel = (v: string) => find(CONTENT_FORMATS, v)?.label ?? v;
export const pillarLabel = (v: string | null) => find(CONTENT_PILLARS, v)?.label ?? null;
export const contentStatus = (v: string) => find(CONTENT_STATUSES, v) ?? CONTENT_STATUSES[0];

/** "19:00:00" → "7:00 p. m." */
export function formatTime(time: string | null) {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  if (h === 12 && m === 0) return "12:00 m.";
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}

/** Hora sugerida por defecto: la del plan (7 p. m.), coherente con la pestaña Horarios */
export const DEFAULT_TIME = "19:00";
export const TIME_PRESETS = [
  { value: "12:00", label: "12:00 m." },
  { value: "17:00", label: "5:00 p. m." },
  { value: "19:00", label: "7:00 p. m." },
  { value: "20:00", label: "8:00 p. m." },
];

// ─── Fechas del calendario (todo como texto YYYY-MM-DD, sin zonas horarias) ──

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** "2026-12" válido o el mes de `today` */
export function parseMonth(value: string | undefined, today: string) {
  const ok = value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
  const [y, m] = (ok ? value : today.slice(0, 7)).split("-").map(Number);
  return { year: y, month: m };
}

export function shiftMonth(year: number, month: number, delta: number) {
  const idx = year * 12 + (month - 1) + delta;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

export function monthLabel(year: number, month: number) {
  const label = new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
  return label.charAt(0).toUpperCase() + label.slice(1).replace(" de ", " ");
}

/** Semanas (lunes a domingo) que cubren el mes; los días de otros meses van marcados */
export function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // lunes = 0
  const start = new Date(first.getTime() - offset * 864e5);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeks = Math.ceil((offset + daysInMonth) / 7);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = new Date(start.getTime() + (w * 7 + d) * 864e5);
      return {
        iso: isoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()),
        day: date.getUTCDate(),
        inMonth: date.getUTCMonth() === month - 1,
      };
    }),
  );
}

/** "2026-12-15" → "Martes 15 de diciembre" */
export function dayLabel(iso: string, opts: { year?: boolean } = {}) {
  const label = new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(opts.year && { year: "numeric" }),
    timeZone: "UTC",
  });
  return label.charAt(0).toUpperCase() + label.slice(1).replace(",", "");
}

/** Orden dentro de un día: primero lo que tiene hora, por hora */
export const byTime = (a: ContentPost, b: ContentPost) =>
  (a.scheduled_time ?? "99").localeCompare(b.scheduled_time ?? "99") || a.created_at.localeCompare(b.created_at);
