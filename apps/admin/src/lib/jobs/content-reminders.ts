import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { folderUrl } from "@/lib/google/drive";
import { notify } from "@/lib/notifications";
import {
  DEFAULT_TIME,
  contentStatus,
  formatLabel,
  formatTime,
  isStory,
  networkInfo,
  pendingVariables,
  type ChecklistItem,
  type ContentPost,
} from "@/lib/content";

/** Minutos de anticipación del aviso «por publicar» */
export const LEAD_MINUTES = 30;
/** Minutos después de la hora para preguntar «¿ya lo publicaste?» */
export const FOLLOWUP_MINUTES = 120;
/** Hora a la que se recuerdan las historias sin hora */
export const STORY_DEFAULT_TIME = "12:00";

/** El «¿ya lo publicaste?» no se envía de noche (22:00–7:00); sale a las 7 a. m. */
const QUIET_FROM = 22 * 60;
const QUIET_UNTIL = 7 * 60;

/** Si el aviso previo llega más tarde que esto (p. ej. el programador estuvo caído), ya no se envía */
const LATE_LIMIT = 60;
/** El «¿ya lo publicaste?» solo se pregunta durante el día siguiente a la hora */
const FOLLOWUP_LIMIT = 36 * 60; // alcanza a cubrir la noche en silencio

export type ReminderPost = Pick<
  ContentPost,
  | "id"
  | "title"
  | "format"
  | "network"
  | "status"
  | "scheduled_date"
  | "scheduled_time"
  | "hook"
  | "caption"
  | "script"
  | "beats"
  | "hook_variants"
  | "checklist"
  | "reminded_for"
  | "followup_for"
  | "drive_folder_id"
  | "media_count"
>;

/** Fecha y minuto del día en Colombia (UTC−5 todo el año, sin horario de verano) */
function bogotaNow(now: Date) {
  const local = new Date(now.getTime() - 5 * 3600_000);
  return { date: local.toISOString().slice(0, 10), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 864e5);
const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Hora efectiva: la programada o, si no tiene, la de por defecto según el formato */
const effectiveTime = (p: ReminderPost) => p.scheduled_time?.slice(0, 5) ?? (isStory(p.format) ? STORY_DEFAULT_TIME : DEFAULT_TIME);
/** Clave del horario: si la publicación se mueve, cambia y el aviso vuelve a salir */
export const scheduleKey = (p: ReminderPost) => `${p.scheduled_date} ${effectiveTime(p)}`;

/** Lo que falta antes de publicar: estado, variables {{…}} y checklist */
function readiness(p: ReminderPost) {
  const out: string[] = [];
  if (["idea", "guion"].includes(p.status)) out.push(`⚠️ Sigue en ${contentStatus(p.status).label.toLowerCase()}`);
  const vars = pendingVariables(p);
  if (vars.length) out.push(`⚠️ Variables sin llenar: ${vars.slice(0, 3).join(", ")}${vars.length > 3 ? "…" : ""}`);
  const todo = ((p.checklist ?? []) as ChecklistItem[]).filter((c) => !c.hecho);
  for (const c of todo.slice(0, 5)) out.push(`☐ ${c.tarea}`);
  if (todo.length > 5) out.push(`… y ${todo.length - 5} pendientes más`);
  return out;
}

/** Enlace a la carpeta de Drive (Telegram lo vuelve tocable; en el celular abre la app de Drive) */
const driveLine = (p: ReminderPost) =>
  p.drive_folder_id && p.media_count
    ? `📁 ${p.media_count} archivo${p.media_count === 1 ? "" : "s"} en Drive: ${folderUrl(p.drive_folder_id)}`
    : isStory(p.format)
      ? "📁 Sin imágenes en Drive todavía"
      : null;

const when = (minutesUntil: number) =>
  minutesUntil > 1 ? `En ${minutesUntil} min` : minutesUntil >= -5 ? "Es hora" : `Hace ${-minutesUntil} min`;

/** Qué toca avisar ahora (puro: sin base de datos, para poder probarlo con cualquier hora) */
export function planReminders(posts: ReminderPost[], now: Date) {
  const { date: today, minutes: nowMin } = bogotaNow(now);
  const until = (p: ReminderPost) => dayDiff(p.scheduled_date!, today) * 1440 + toMinutes(effectiveTime(p)) - nowMin;
  const active = posts.filter((p) => p.scheduled_date && p.status !== "publicado");
  const due = active.filter((p) => {
    const m = until(p);
    return p.reminded_for !== scheduleKey(p) && m <= LEAD_MINUTES && m > -LATE_LIMIT;
  });
  const quiet = nowMin >= QUIET_FROM || nowMin < QUIET_UNTIL;
  const followups = active.filter((p) => {
    if (quiet) return false;
    const m = until(p);
    return p.followup_for !== scheduleKey(p) && m <= -FOLLOWUP_MINUTES && m > -FOLLOWUP_LIMIT;
  });
  return { today, nowMin, until, due, followups };
}

/**
 * Avisos del calendario de contenido. Lo llama el programador de Supabase cada 10 minutos:
 * - Posts (reel, carrusel, foto, directo): uno por publicación, 30 min antes.
 * - Historias: agrupadas por hora, 30 min antes (las sin hora, a las 12 m.).
 * - «¿Ya lo publicaste?»: 2 h después de la hora si no está marcada como publicada.
 * Cada aviso se envía una sola vez por horario (columnas reminded_for / followup_for).
 */
export async function sendContentReminders(now = new Date()) {
  const supabase = createAdminClient();
  const { date: today } = bogotaNow(now);
  const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("content_posts")
    .select(
      "id, title, format, network, status, scheduled_date, scheduled_time, hook, caption, script, beats, hook_variants, checklist, reminded_for, followup_for, drive_folder_id, media_count",
    )
    .in("scheduled_date", [yesterday, today])
    .neq("status", "publicado");
  if (error) return { error: error.message };

  const { nowMin, until, due, followups } = planReminders((data ?? []) as ReminderPost[], now);

  const sent: string[] = [];

  // ─── Posts: un aviso por publicación (cada una tiene su caption y su checklist)
  for (const p of due.filter((p) => !isStory(p.format))) {
    const m = until(p);
    const lines = [
      `${formatTime(`${effectiveTime(p)}:00`)}${p.scheduled_time ? "" : " (sin hora fija)"} · ${networkInfo(p.network).short}`,
      p.hook && p.hook !== p.title ? `Gancho: «${p.hook}»` : null,
      ...readiness(p),
      driveLine(p),
      "Abre la ficha para copiar el caption y los hashtags.",
    ].filter(Boolean);
    await notify({
      type: "contenido.post",
      title: `${when(m)}: ${formatLabel(p.format).split(" /")[0]} · ${p.title}`,
      body: lines.join("\n"),
      link: `/calendario/${p.id}`,
      data: { post_id: p.id, scheduled: scheduleKey(p) },
    });
    sent.push(`post:${p.id}`);
  }

  // ─── Historias: agrupadas por horario (suelen ser varias seguidas)
  const stories = due.filter((p) => isStory(p.format));
  const groups = new Map<string, ReminderPost[]>();
  for (const p of stories) groups.set(scheduleKey(p), [...(groups.get(scheduleKey(p)) ?? []), p]);
  for (const group of groups.values()) {
    const first = group[0];
    const m = until(first);
    const lines = group.map((p) => {
      const missing = readiness(p);
      const drive = driveLine(p);
      return `• ${p.title}${[...missing, ...(drive ? [drive] : [])].map((x) => `\n   ${x}`).join("")}`;
    });
    await notify({
      type: "contenido.historia",
      title:
        group.length === 1
          ? `${when(m)}: historia · ${first.title}`
          : `${when(m)}: ${group.length} historias por subir`,
      body: [`${formatTime(`${effectiveTime(first)}:00`)}${first.scheduled_time ? "" : " (sin hora fija)"} · ${networkInfo(first.network).short}`, ...lines].join("\n"),
      link: group.length === 1 ? `/calendario/${first.id}` : `/calendario?mes=${first.scheduled_date!.slice(0, 7)}`,
      data: { post_ids: group.map((p) => p.id), scheduled: scheduleKey(first) },
    });
    sent.push(`historias:${group.length}`);
  }

  // ─── «¿Ya lo publicaste?»: uno solo con todo lo que pasó de la hora
  if (followups.length) {
    const lines = followups.map(
      (p) => `• ${formatTime(`${effectiveTime(p)}:00`)} · ${formatLabel(p.format).split(" /")[0]}: ${p.title} (${contentStatus(p.status).label.toLowerCase()})`,
    );
    await notify({
      type: "contenido.pendiente",
      title:
        followups.length === 1
          ? `¿Ya publicaste «${followups[0].title}»?`
          : `¿Ya publicaste estas ${followups.length} piezas?`,
      body: [...lines, "Si ya salió, márcala como publicada (y pega el enlace). Si no, muévela a otro día."].join("\n"),
      link: followups.length === 1 ? `/calendario/${followups[0].id}` : `/calendario?mes=${followups[0].scheduled_date!.slice(0, 7)}`,
      data: { post_ids: followups.map((p) => p.id) },
    });
    sent.push(`pendiente:${followups.length}`);
  }

  // Marcar como avisadas (aunque el tipo esté desactivado en Telegram, queda en la campana)
  for (const p of due) await supabase.from("content_posts").update({ reminded_for: scheduleKey(p) }).eq("id", p.id);
  for (const p of followups) await supabase.from("content_posts").update({ followup_for: scheduleKey(p) }).eq("id", p.id);

  return { today, now: `${String(Math.floor(nowMin / 60)).padStart(2, "0")}:${String(nowMin % 60).padStart(2, "0")}`, sent };
}
