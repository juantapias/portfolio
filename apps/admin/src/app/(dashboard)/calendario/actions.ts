"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONTENT_FORMATS, CONTENT_NETWORKS, CONTENT_PILLARS, CONTENT_STATUSES } from "@/lib/content";

export type FormState = { error?: string };

const text = (fd: FormData, key: string) => {
  const v = String(fd.get(key) ?? "").trim();
  return v === "" ? null : v;
};

const oneOf = (list: readonly { value: string }[], v: string | null) => (v && list.some((x) => x.value === v) ? v : null);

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
  };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("content_posts").update(post).eq("id", id)
    : await supabase.from("content_posts").insert(post);
  if (error) return { error: error.message };

  revalidatePath("/calendario", "layout");
  // Volver al mes de la publicación (o al banco de ideas si no tiene fecha)
  redirect(date ? `/calendario?mes=${date.slice(0, 7)}` : "/calendario#ideas");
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
export async function setPostStatus(fd: FormData) {
  const id = String(fd.get("id"));
  const status = oneOf(CONTENT_STATUSES, text(fd, "status"));
  if (!status) return;
  const supabase = await createClient();
  await supabase.from("content_posts").update({ status }).eq("id", id);
  revalidatePath("/calendario", "layout");
}

// ─── Importar un plan ──────────────────────────────────────────────

export type ImportState = { error?: string };

/** Crea las publicaciones marcadas en la vista previa. Omite las que ya existen (misma fecha y título). */
export async function importPosts(_prev: ImportState, fd: FormData): Promise<ImportState> {
  let rows: unknown;
  try {
    rows = JSON.parse(String(fd.get("rows") ?? "[]"));
  } catch {
    return { error: "No se pudo leer la vista previa. Vuelve a analizar el texto." };
  }
  if (!Array.isArray(rows) || rows.length === 0) return { error: "No hay publicaciones marcadas para importar." };
  if (rows.length > 200) return { error: "Máximo 200 publicaciones por importación." };

  const s = (v: unknown, max = 5000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const posts = [];
  for (const r of rows as Record<string, unknown>[]) {
    const title = s(r.title, 200);
    const date = s(r.date);
    const validDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
    const time = validDate && s(r.time) && /^\d{2}:\d{2}$/.test(String(r.time)) ? String(r.time) : null;
    const status = oneOf(CONTENT_STATUSES, s(r.status)) ?? "idea";
    if (!title) continue;
    posts.push({
      title,
      network: oneOf(CONTENT_NETWORKS, s(r.network)) ?? "ambas",
      format: oneOf(CONTENT_FORMATS, s(r.format)) ?? "reel",
      pillar: oneOf(CONTENT_PILLARS, s(r.pillar)),
      // Sin fecha no puede estar programada ni publicada
      status: !validDate && ["programado", "publicado"].includes(status) ? "idea" : status,
      scheduled_date: validDate,
      scheduled_time: time,
      hook: s(r.hook, 500),
      script: s(r.script),
      caption: s(r.caption),
    });
  }
  if (posts.length === 0) return { error: "Ninguna fila tiene título." };

  const supabase = await createClient();
  // Evita duplicados si pegas el mismo plan dos veces
  const dates = [...new Set(posts.map((p) => p.scheduled_date).filter(Boolean))] as string[];
  const [{ data: dated }, { data: ideas }] = await Promise.all([
    dates.length
      ? supabase.from("content_posts").select("title, scheduled_date").in("scheduled_date", dates)
      : Promise.resolve({ data: [] as { title: string; scheduled_date: string | null }[] }),
    supabase.from("content_posts").select("title, scheduled_date").is("scheduled_date", null),
  ]);
  const existing = [...(dated ?? []), ...(ideas ?? [])];
  const key = (t: string, d: string | null) => `${d ?? ""}|${t.toLowerCase()}`;
  const seen = new Set(existing.map((e) => key(e.title, e.scheduled_date)));
  const fresh = posts.filter((p) => !seen.has(key(p.title, p.scheduled_date)) && (seen.add(key(p.title, p.scheduled_date)), true));
  const skipped = posts.length - fresh.length;

  if (fresh.length) {
    const { error } = await supabase.from("content_posts").insert(fresh);
    if (error) return { error: error.message };
  }

  revalidatePath("/calendario", "layout");
  const first = fresh.map((p) => p.scheduled_date).filter(Boolean).sort()[0] ?? posts.map((p) => p.scheduled_date).filter(Boolean).sort()[0];
  const qs = new URLSearchParams({ importadas: String(fresh.length), ...(skipped && { omitidas: String(skipped) }), ...(first && { mes: first.slice(0, 7) }) });
  redirect(`/calendario?${qs}`);
}
