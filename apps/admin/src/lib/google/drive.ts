import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Google Drive como almacenamiento del calendario de contenido.
 *
 * OAuth de usuario (no la cuenta de servicio: esas no tienen cuota en un Drive personal)
 * con el permiso `drive.file`, que solo da acceso a lo que crea el admin. Los tokens viven
 * en `integrations` (provider = google_drive); el refresh token no caduca mientras la app
 * de Google Cloud esté «En producción» (en «Prueba» Google lo invalida a los 7 días).
 *
 * Estructura: tapias.dev / Historias|Posts / AAAA-MM / «AAAA-MM-DD · título»
 * (las ideas sin fecha van en «Ideas» dentro de Historias o Posts).
 */

export const DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive.file", "openid", "email"];
export const ROOT_NAME = "tapias.dev";
/** Subcarpeta según el formato: las historias aparte de reels, carruseles, fotos y directos */
const kindName = (format: string) => (format === "historia" ? "Historias" : "Posts");
const FOLDER_MIME = "application/vnd.google-apps.folder";
const API = "https://www.googleapis.com/drive/v3";

export function isDriveConfigured() {
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
}

/** El redirect se arma con el origen de la petición: sirve igual en localhost y en producción */
export const redirectUri = (origin: string) => `${origin}/api/integrations/google-drive/callback`;

export function getAuthUrl(state: string, origin: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: DRIVE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent", // garantiza un refresh token nuevo al reconectar
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      ...body,
    }),
    cache: "no-store",
  });
  const json = (await res.json()) as TokenResponse;
  if (!res.ok || json.error) {
    if (json.error === "invalid_grant") throw new DriveAuthError();
    throw new Error(json.error_description || json.error || `Google OAuth ${res.status}`);
  }
  return json;
}

/** La conexión se perdió (revocada, o la app quedó en «Prueba» y pasaron 7 días) */
export class DriveAuthError extends Error {
  constructor() {
    super("Se perdió la conexión con Google Drive. Vuelve a conectarlo en Ajustes.");
  }
}

/** Intercambia el `code` del callback y guarda la conexión */
export async function connectWithCode(code: string, origin: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri(origin) });
  if (!t.scope.includes("drive.file")) throw new Error("No se concedió el permiso de Drive.");
  if (!t.refresh_token) throw new Error("Google no devolvió el refresh token. Quita el acceso en tu cuenta de Google y vuelve a conectar.");

  const me = (await (
    await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${t.access_token}` } })
  ).json()) as { sub: string; email?: string };

  const supabase = createAdminClient();
  // Si es la misma cuenta, se conserva la carpeta raíz ya creada
  const { data: prev } = await supabase.from("integrations").select("account_id, settings").eq("provider", "google_drive").maybeSingle();
  const { error } = await supabase.from("integrations").upsert({
    provider: "google_drive",
    account_id: me.sub,
    account_name: me.email ?? null,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    refresh_expires_at: null,
    scopes: t.scope.split(" "),
    settings: prev?.account_id === me.sub ? (prev.settings ?? {}) : {},
    connected_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function getDriveConnection() {
  const { data } = await createAdminClient()
    .from("integrations")
    .select("account_name, connected_at, settings")
    .eq("provider", "google_drive")
    .maybeSingle();
  return data as { account_name: string | null; connected_at: string; settings: { root_folder_id?: string } } | null;
}

export async function disconnectDrive() {
  const supabase = createAdminClient();
  const { data } = await supabase.from("integrations").select("refresh_token").eq("provider", "google_drive").maybeSingle();
  // Revoca en Google (si falla, igual se borra aquí); los archivos se quedan en tu Drive
  if (data?.refresh_token) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(data.refresh_token)}`, { method: "POST" }).catch(() => {});
  }
  await supabase.from("integrations").delete().eq("provider", "google_drive");
}

/** Access token vigente (dura 1 h); se renueva si vence en menos de 5 minutos */
async function getAccessToken() {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("integrations")
    .select("access_token, refresh_token, expires_at")
    .eq("provider", "google_drive")
    .maybeSingle();
  if (!data) throw new Error("Google Drive no está conectado. Conéctalo en Ajustes.");
  if (new Date(data.expires_at).getTime() - Date.now() > 5 * 60_000) return data.access_token as string;

  const fresh = await tokenRequest({ grant_type: "refresh_token", refresh_token: data.refresh_token });
  await supabase
    .from("integrations")
    .update({
      access_token: fresh.access_token,
      expires_at: new Date(Date.now() + fresh.expires_in * 1000).toISOString(),
      ...(fresh.refresh_token && { refresh_token: fresh.refresh_token }),
    })
    .eq("provider", "google_drive");
  return fresh.access_token;
}

async function drive<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
    cache: "no-store",
  });
  if (res.status === 401) throw new DriveAuthError();
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw Object.assign(new Error(err?.error?.message ?? `Google Drive ${res.status}`), { status: res.status });
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

// ─── Carpetas ──────────────────────────────────────────────────────

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

async function createFolder(name: string, parent?: string) {
  const f = await drive<{ id: string }>("/files?fields=id", {
    method: "POST",
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parent && { parents: [parent] }) }),
  });
  return f.id;
}

async function findFolder(name: string, parent: string) {
  const query = `name = '${q(name)}' and '${parent}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`;
  const r = await drive<{ files: { id: string }[] }>(`/files?q=${encodeURIComponent(query)}&fields=files(id)&pageSize=1`);
  return r.files[0]?.id ?? null;
}

/** Carpeta raíz «tapias.dev» (se recrea si la borraste; si tenía otro nombre, se renombra) */
async function rootFolder() {
  const supabase = createAdminClient();
  const conn = await getDriveConnection();
  const saved = conn?.settings?.root_folder_id;
  if (saved) {
    const f = await folderInfo(saved);
    if (f) {
      if (f.name !== ROOT_NAME) await drive(`/files/${saved}?fields=id`, { method: "PATCH", body: JSON.stringify({ name: ROOT_NAME }) });
      return saved;
    }
  }
  const id = await createFolder(ROOT_NAME);
  await supabase
    .from("integrations")
    .update({ settings: { ...(conn?.settings ?? {}), root_folder_id: id } })
    .eq("provider", "google_drive");
  return id;
}

/** Nombre y carpetas padre de una carpeta (null si no existe o está en la papelera) */
async function folderInfo(id: string) {
  try {
    const f = await drive<{ name: string; parents?: string[]; trashed: boolean }>(`/files/${id}?fields=name,parents,trashed`);
    return f.trashed ? null : { name: f.name, parents: f.parents ?? [] };
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null;
    throw e;
  }
}

async function child(name: string, parent: string) {
  return (await findFolder(name, parent)) ?? (await createFolder(name, parent));
}

/** Manda a la papelera una carpeta vacía (las del orden anterior que quedan sin nada) */
async function trashIfEmpty(id: string) {
  const query = `'${id}' in parents and trashed = false`;
  const r = await drive<{ files: { id: string }[] }>(`/files?q=${encodeURIComponent(query)}&fields=files(id)&pageSize=1`);
  if (!r.files.length) await trashFile(id);
}

type FolderPost = { id: string; title: string; format: string; scheduled_date: string | null; drive_folder_id: string | null };

/**
 * Carpeta de una publicación en tapias.dev / Historias|Posts / AAAA-MM / «fecha · título».
 * La crea si no existe (o si la mandaste a la papelera) y, si ya existe en otro lugar o con
 * otro nombre (cambió el formato, la fecha o el título, o venía del orden anterior), la mueve
 * y la renombra. Devuelve su id y lo guarda en content_posts.drive_folder_id.
 */
export async function ensurePostFolder(post: FolderPost) {
  const root = await rootFolder();
  const kind = await child(kindName(post.format), root);
  const parent = await child(post.scheduled_date?.slice(0, 7) ?? "Ideas", kind);
  const name = `${post.scheduled_date ?? "Sin fecha"} · ${post.title}`.replace(/[\\/]/g, "-").slice(0, 120);

  const current = post.drive_folder_id ? await folderInfo(post.drive_folder_id) : null;
  if (current && post.drive_folder_id) {
    const old = current.parents.filter((p) => p !== parent);
    if (old.length || current.name !== name) {
      const params = new URLSearchParams({ fields: "id" });
      if (old.length) {
        params.set("addParents", parent);
        params.set("removeParents", old.join(","));
      }
      await drive(`/files/${post.drive_folder_id}?${params}`, { method: "PATCH", body: JSON.stringify({ name }) });
      // La carpeta de mes (u orden anterior) de donde salió, si quedó vacía
      for (const o of old) if (o !== root && o !== kind) await trashIfEmpty(o).catch(() => {});
    }
    return post.drive_folder_id;
  }

  const id = await createFolder(name, parent);
  await createAdminClient().from("content_posts").update({ drive_folder_id: id }).eq("id", post.id);
  return id;
}

export const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;

// ─── Archivos ──────────────────────────────────────────────────────

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  thumbnailLink?: string;
  webViewLink: string;
  createdTime: string;
}

export async function listFolder(folderId: string) {
  const query = `'${folderId}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`;
  const r = await drive<{ files: DriveFile[] }>(
    `/files?q=${encodeURIComponent(query)}&orderBy=name&pageSize=100&fields=files(id,name,mimeType,size,thumbnailLink,webViewLink,createdTime)`,
  );
  return r.files;
}

/**
 * Abre una subida reanudable: el navegador sube el archivo directo a Google con la URL
 * devuelta (no pasa por Vercel, así que los videos pesados no chocan con el límite de 4.5 MB).
 * `origin` debe ser el del navegador para que Google acepte el PUT (CORS).
 */
export async function startResumableUpload(folderId: string, file: { name: string; type: string; size: number }, origin: string) {
  const token = await getAccessToken();
  const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": file.type || "application/octet-stream",
      "X-Upload-Content-Length": String(file.size),
      Origin: origin,
    },
    body: JSON.stringify({ name: file.name, parents: [folderId] }),
    cache: "no-store",
  });
  if (res.status === 401) throw new DriveAuthError();
  const url = res.headers.get("location");
  if (!res.ok || !url) throw new Error(`No se pudo iniciar la subida a Drive (${res.status})`);
  return url;
}

/** Manda un archivo a la papelera de Drive (se puede recuperar 30 días) */
export async function trashFile(fileId: string) {
  await drive(`/files/${fileId}?fields=id`, { method: "PATCH", body: JSON.stringify({ trashed: true }) });
}

/** Miniatura de un archivo (las de Drive exigen el token, por eso se sirven desde el admin) */
export async function fetchThumbnail(fileId: string, size = 480) {
  const f = await drive<{ thumbnailLink?: string }>(`/files/${fileId}?fields=thumbnailLink`);
  if (!f.thumbnailLink) return null;
  const token = await getAccessToken();
  const res = await fetch(f.thumbnailLink.replace(/=s\d+$/, `=s${size}`), { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  return res.ok ? res : null;
}

/**
 * Reacomoda la carpeta de una publicación que ya tiene archivos (tras cambiarle fecha, título
 * o formato). Se llama en segundo plano: si Drive no está conectado o falla, no pasa nada.
 */
export async function syncPostFolder(postId: string) {
  try {
    if (!isDriveConfigured() || !(await getDriveConnection())) return;
    const { data } = await createAdminClient()
      .from("content_posts")
      .select("id, title, format, scheduled_date, drive_folder_id")
      .eq("id", postId)
      .maybeSingle();
    if (data?.drive_folder_id) await ensurePostFolder(data);
  } catch (e) {
    console.error("[drive] sync folder", (e as Error).message);
  }
}
