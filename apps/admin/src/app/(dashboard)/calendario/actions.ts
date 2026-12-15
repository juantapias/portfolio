"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { syncPostFolder } from "@/lib/google/drive";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONTENT_FORMATS, CONTENT_NETWORKS, CONTENT_PILLARS, CONTENT_STATUSES, DEFAULT_TIME, pendingVariables, statusRank, type ChecklistItem } from "@/lib/content";

export type FormState = { error?: string };

const text = (fd: FormData, key: string) => {
  const v = String(fd.get(key) ?? "").trim();
  return v === "" ? null : v;
};

const oneOf = (list: readonly { value: string }[], v: string | null) => (v && list.some((x) => x.value === v) ? v : null);

/** Programar o publicar con variables {{…}} sin llenar: casi siempre es un olvido */
function variablesError(status: string, post: Parameters<typeof pendingVariables>[0]) {
  if (!["programado", "publicado"].includes(status)) return null;
  const vars = pendingVariables(post);
  return vars.length
    ? `Antes de marcarla como ${status === "programado" ? "programada" : "publicada"}, llena ${vars.length === 1 ? "la variable" : `las ${vars.length} variables`}: ${vars.slice(0, 4).join(", ")}${vars.length > 4 ? "…" : ""}`
    : null;
}

export async function savePost(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = text(fd, "id");
  const title = text(fd, "title");
  if (!title) return { error: "Ponle un título (aunque sea provisional)." };

  const network = oneOf(CONTENT_NETWORKS, text(fd, "network"));
  const format = oneOf(CONTENT_FORMATS, text(fd, "format"));
  const status = oneOf(CONTENT_STATUSES, text(fd, "status"));
  if (!network || !format || !status) return { error: "Red, formato o estado inválidos." };

  const date = text(fd, "scheduled_date");
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Fecha inválida." };
  const time = date ? text(fd, "scheduled_time") : null; // sin fecha no tiene sentido una hora
  if (time && !/^\d{2}:\d{2}$/.test(time)) return { error: "Hora inválida." };
  if (["programado", "publicado"].includes(status) && !date) {
    return { error: "Para marcarla como programada o publicada, ponle fecha." };
  }

  const url = text(fd, "published_url");
  if (url && !/^https:\/\//.test(url)) return { error: "El enlace debe empezar por https://" };

  const episodeRaw = text(fd, "episode");
  const episode = episodeRaw ? Number(episodeRaw) : null;
  if (episode !== null && !Number.isInteger(episode)) return { error: "El episodio debe ser un número." };

  const post = {
    title,
    network,
    format,
    status,
    pillar: oneOf(CONTENT_PILLARS, text(fd, "pillar")),
    scheduled_date: date,
    scheduled_time: time,
    hook: text(fd, "hook"),
    script: text(fd, "script"),
    caption: text(fd, "caption"),
    published_url: url,
    series: text(fd, "series"),
    episode,
    cta: text(fd, "cta"),
    measure: text(fd, "measure"),
  };

  const supabase = await createClient();
  // Las variables también pueden estar en los beats y variantes importados (no se editan aquí)
  const { data: stored } = id
    ? await supabase.from("content_posts").select("beats, hook_variants").eq("id", id).maybeSingle()
    : { data: null };
  const blocked = variablesError(status, { ...post, beats: stored?.beats ?? [], hook_variants: stored?.hook_variants ?? [] });
  if (blocked) return { error: blocked };

  const { error } = id
    ? await supabase.from("content_posts").update(post).eq("id", id)
    : await supabase.from("content_posts").insert(post);
  if (error) return { error: error.message };
  // Si ya tiene carpeta en Drive, se mueve/renombra según la nueva fecha, título o formato
  if (id) after(() => syncPostFolder(id));

  revalidatePath("/calendario", "layout");
  // Al editar, volver a la ficha; al crear, al mes de la publicación (o al banco de ideas)
  redirect(id ? `/calendario/${id}` : date ? `/calendario?mes=${date.slice(0, 7)}` : "/calendario#ideas");
}

export async function deletePost(fd: FormData) {
  const id = String(fd.get("id"));
  const month = String(fd.get("month") ?? "");
  const supabase = await createClient();
  await supabase.from("content_posts").delete().eq("id", id);
  revalidatePath("/calendario", "layout");
  redirect(/^\d{4}-\d{2}$/.test(month) ? `/calendario?mes=${month}` : "/calendario");
}

/** Cambio rápido de estado desde la ficha (sin abrir el formulario) */
export async function changeStatus(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id"));
  const status = oneOf(CONTENT_STATUSES, text(fd, "status"));
  if (!status) return { error: "Estado inválido." };
  const supabase = await createClient();
  const { data: post } = await supabase
    .from("content_posts")
    .select("title, hook, caption, script, beats, hook_variants, scheduled_date")
    .eq("id", id)
    .maybeSingle();
  if (!post) return { error: "No se encontró la publicación." };
  if (["programado", "publicado"].includes(status) && !post.scheduled_date) {
    return { error: "Ponle fecha antes de marcarla como programada o publicada." };
  }
  const blocked = variablesError(status, post);
  if (blocked) return { error: blocked };
  const { error } = await supabase.from("content_posts").update({ status }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/calendario", "layout");
  return {};
}

/** Marca o desmarca una tarea del checklist «Antes de publicar» */
export async function toggleChecklist(id: string, index: number, hecho: boolean) {
  if (!Number.isInteger(index) || index < 0) return;
  const supabase = await createClient();
  const { data } = await supabase.from("content_posts").select("checklist").eq("id", id).maybeSingle();
  const list = ((data?.checklist ?? []) as ChecklistItem[]).slice();
  if (!list[index]) return;
  list[index] = { ...list[index], hecho: Boolean(hecho) };
  await supabase.from("content_posts").update({ checklist: list }).eq("id", id);
  revalidatePath(`/calendario/${id}`);
}

// ─── Importar un plan ──────────────────────────────────────────────

export type ImportState = { error?: string };

const s = (v: unknown, max = 20000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const intOrNull = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
const arr = <T,>(v: unknown, max = 200): T[] => (Array.isArray(v) ? (v.slice(0, max) as T[]) : []);

/**
 * Crea o actualiza las publicaciones marcadas en la vista previa.
 * - Con `id` del esquema: si ya existe, se actualiza (sin retroceder el estado ni
 *   desmarcar tareas del checklist que ya marcaste en el admin).
 * - Sin `id`: se omite si ya hay una con la misma fecha y título.
 */
export async function importPosts(_prev: ImportState, fd: FormData): Promise<ImportState> {
  let rows: unknown;
  try {
    rows = JSON.parse(String(fd.get("rows") ?? "[]"));
  } catch {
    return { error: "No se pudo leer la vista previa. Vuelve a analizar el texto." };
  }
  if (!Array.isArray(rows) || rows.length === 0) return { error: "No hay publicaciones marcadas para importar." };
  if (rows.length > 200) return { error: "Máximo 200 publicaciones por importación." };

  const posts = [];
  for (const r of rows as Record<string, unknown>[]) {
    const title = s(r.title, 200);
    if (!title) continue;
    const date = s(r.date);
    const validDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
    const time = validDate && typeof r.time === "string" && /^\d{2}:\d{2}$/.test(r.time) ? r.time : null;
    const status = oneOf(CONTENT_STATUSES, s(r.status)) ?? "idea";
    const x = (r.extra && typeof r.extra === "object" ? r.extra : {}) as Record<string, unknown>;
    // `raw` guarda el objeto original sin el guion (ya está en `script`), para no duplicar ~3 KB por pieza
    const raw = x.raw && typeof x.raw === "object" ? { ...(x.raw as Record<string, unknown>) } : null;
    if (raw) delete raw.guion_completo;
    posts.push({
      title,
      network: oneOf(CONTENT_NETWORKS, s(r.network)) ?? "ambas",
      format: oneOf(CONTENT_FORMATS, s(r.format)) ?? "reel",
      pillar: oneOf(CONTENT_PILLARS, s(r.pillar)),
      status: !validDate && ["programado", "publicado"].includes(status) ? "idea" : status,
      scheduled_date: validDate,
      scheduled_time: time,
      hook: s(r.hook, 1000),
      script: s(r.script),
      caption: s(r.caption, 5000),
      external_id: s(x.external_id, 200),
      source_file: s(x.source_file, 500),
      timezone: s(x.timezone, 64) ?? "America/Bogota",
      series: s(x.series, 120),
      episode: intOrNull(x.episode),
      format_detail: s(x.format_detail, 500),
      formula: s(x.formula, 300),
      duration: s(x.duration, 300),
      duration_sec: intOrNull(x.duration_sec),
      cta: s(x.cta, 500),
      measure: s(x.measure, 1000),
      audience: s(x.audience, 1000),
      reference: s(x.reference, 1000),
      notes: s(x.notes),
      hook_variants: arr(x.hook_variants, 20),
      hook_notes: s(x.hook_notes),
      beats: arr(x.beats),
      script_notes: s(x.script_notes),
      shots: arr<string>(x.shots).filter((v) => typeof v === "string"),
      other_sections: arr(x.other_sections, 50),
      hashtags: arr<string>(x.hashtags, 60).filter((v) => typeof v === "string"),
      checklist: arr<{ tarea: string; hecho: boolean }>(x.checklist, 100),
      raw,
    });
  }
  if (posts.length === 0) return { error: "Ninguna fila tiene título." };

  const supabase = await createClient();

  // 1. Con id: actualizar las que existen
  const ids = posts.map((p) => p.external_id).filter(Boolean) as string[];
  const { data: known } = ids.length
    ? await supabase.from("content_posts").select("id, external_id, status, checklist").in("external_id", ids)
    : { data: [] as { id: string; external_id: string; status: string; checklist: { tarea: string; hecho: boolean }[] }[] };
  const byExternal = new Map((known ?? []).map((k) => [k.external_id, k]));

  let updated = 0;
  for (const p of posts.filter((p) => p.external_id && byExternal.has(p.external_id))) {
    const current = byExternal.get(p.external_id!)!;
    const done = new Set(((current.checklist ?? []) as ChecklistItem[]).filter((c) => c.hecho).map((c) => c.tarea.trim()));
    const { error } = await supabase
      .from("content_posts")
      .update({
        ...p,
        // El estado no retrocede: si ya la grabaste o publicaste, reimportar el guion no la devuelve a «Guion»
        status: statusRank(current.status) > statusRank(p.status) ? current.status : p.status,
        checklist: p.checklist.map((c) => ({ ...c, hecho: c.hecho || done.has(c.tarea.trim()) })),
      })
      .eq("id", current.id);
    if (error) return { error: `«${p.title}»: ${error.message}` };
    updated++;
  }

  // 2. Nuevas: sin id (o con id que no existe). Las sin id se omiten si ya hay una con la misma fecha y título
  const candidates = posts.filter((p) => !(p.external_id && byExternal.has(p.external_id)));
  const dates = [...new Set(candidates.map((p) => p.scheduled_date).filter(Boolean))] as string[];
  const [{ data: dated }, { data: ideas }] = await Promise.all([
    dates.length
      ? supabase.from("content_posts").select("title, scheduled_date").in("scheduled_date", dates)
      : Promise.resolve({ data: [] as { title: string; scheduled_date: string | null }[] }),
    supabase.from("content_posts").select("title, scheduled_date").is("scheduled_date", null),
  ]);
  const key = (t: string, d: string | null) => `${d ?? ""}|${t.toLowerCase()}`;
  const seen = new Set([...(dated ?? []), ...(ideas ?? [])].map((e) => key(e.title, e.scheduled_date)));
  const fresh = candidates.filter((p) => {
    const k = key(p.title, p.scheduled_date);
    if (!p.external_id && seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const skipped = candidates.length - fresh.length;

  if (fresh.length) {
    const { error } = await supabase.from("content_posts").insert(fresh);
    if (error) return { error: error.message };
  }

  revalidatePath("/calendario", "layout");
  const first = posts.map((p) => p.scheduled_date).filter(Boolean).sort()[0];
  const qs = new URLSearchParams({
    importadas: String(fresh.length),
    ...(updated && { actualizadas: String(updated) }),
    ...(skipped && { omitidas: String(skipped) }),
    ...(first && { mes: first.slice(0, 7) }),
  });
  redirect(`/calendario?${qs}`);
}

/**
 * Arrastrar y soltar en el calendario: cambia el día (conserva la hora) o la devuelve
 * al banco de ideas (date = null). Las publicadas no se mueven.
 */
export async function movePost(id: string, date: string | null): Promise<FormState> {
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Fecha inválida." };
  const supabase = await createClient();
  const { data: post } = await supabase.from("content_posts").select("status, scheduled_time").eq("id", id).maybeSingle();
  if (!post) return { error: "No se encontró la publicación." };
  if (post.status === "publicado") return { error: "Ya está publicada: no se puede mover." };

  const update: Record<string, string | null> = { scheduled_date: date };
  // Una idea que entra al calendario toma la hora por defecto
  if (date && !post.scheduled_time) update.scheduled_time = `${DEFAULT_TIME}:00`;
  // Programada sin fecha no tiene sentido: vuelve a producción
  if (!date && post.status === "programado") update.status = "produccion";

  const { error } = await supabase.from("content_posts").update(update).eq("id", id);
  if (error) return { error: error.message };
  after(() => syncPostFolder(id));
  revalidatePath("/calendario", "layout");
  return {};
}
