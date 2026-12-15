"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ensurePostFolder, listFolder, startResumableUpload, trashFile } from "@/lib/google/drive";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

const MAX_BYTES = 5 * 1024 ** 3; // 5 GB por archivo

async function loadPost(postId: string) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) throw new Error("Tu sesión expiró. Vuelve a entrar.");
  const { data } = await supabase
    .from("content_posts")
    .select("id, title, format, scheduled_date, drive_folder_id")
    .eq("id", postId)
    .maybeSingle();
  if (!data) throw new Error("No se encontró la publicación.");
  return { supabase, post: data };
}

/** Cuenta los archivos de la carpeta y lo guarda (para el 📎 del calendario) */
async function syncCount(postId: string, folderId: string) {
  const { supabase } = await loadPost(postId);
  const files = await listFolder(folderId);
  await supabase.from("content_posts").update({ media_count: files.length }).eq("id", postId);
  revalidatePath("/calendario", "layout");
}

/**
 * Prepara la subida de varios archivos: crea la carpeta de la publicación en Drive (si no
 * existe) y devuelve una URL de subida por archivo. El navegador sube directo a Google.
 */
export async function startUploads(
  postId: string,
  files: { name: string; type: string; size: number }[],
): Promise<Result<{ uploads: string[] }>> {
  try {
    if (!files.length) return { error: "No elegiste archivos." };
    const bad = files.find((f) => !/^(image|video)\//.test(f.type));
    if (bad) return { error: `«${bad.name}» no es una imagen ni un video.` };
    const big = files.find((f) => f.size > MAX_BYTES);
    if (big) return { error: `«${big.name}» pesa más de 5 GB.` };

    const { post } = await loadPost(postId);
    const origin = (await headers()).get("origin");
    if (!origin) return { error: "No se pudo identificar el origen de la subida." };
    const folder = await ensurePostFolder(post);
    const uploads = await Promise.all(files.map((f) => startResumableUpload(folder, f, origin)));
    return { uploads };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Después de subir: actualiza el conteo y refresca la ficha */
export async function finishUploads(postId: string): Promise<Result> {
  try {
    const { post } = await loadPost(postId);
    if (post.drive_folder_id) await syncCount(postId, post.drive_folder_id);
    revalidatePath(`/calendario/${postId}`);
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Manda un archivo a la papelera de Drive (recuperable 30 días desde Drive) */
export async function trashMedia(postId: string, fileId: string): Promise<Result> {
  try {
    const { post } = await loadPost(postId);
    if (!post.drive_folder_id) return { error: "Esta publicación no tiene carpeta en Drive." };
    // Solo archivos de la carpeta de esta publicación
    const files = await listFolder(post.drive_folder_id);
    if (!files.some((f) => f.id === fileId)) return { error: "El archivo no está en la carpeta de esta publicación." };
    await trashFile(fileId);
    await syncCount(postId, post.drive_folder_id);
    revalidatePath(`/calendario/${postId}`);
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}
