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
