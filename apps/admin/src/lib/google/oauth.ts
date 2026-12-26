import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

/** OAuth de usuario de Google, compartido por Drive y Calendar (mismo cliente de Google Cloud). */

export type GoogleProvider = "google_drive" | "google_calendar";

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  error?: string;
  error_description?: string;
}

/** La conexión se perdió (revocada, o la app quedó en «Prueba» y pasaron 7 días) */
export class GoogleAuthError extends Error {
  constructor(service: string) {
    super(`Se perdió la conexión con ${service}. Vuelve a conectarlo en Ajustes.`);
  }
}

export function isOAuthConfigured() {
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
}

export async function tokenRequest(service: string, body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      ...body,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  const json = (await res.json()) as TokenResponse;
  if (!res.ok || json.error) {
    if (json.error === "invalid_grant") throw new GoogleAuthError(service);
    throw new Error(json.error_description || json.error || `Google OAuth ${res.status}`);
  }
  return json;
}

/**
 * Borra la conexión. Google revoca el acceso de la app entera, no de un solo token:
 * si la otra integración de Google sigue conectada, no se revoca para no tumbarla.
 */
export async function disconnectGoogle(provider: GoogleProvider) {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("integrations")
    .select("provider, refresh_token")
    .in("provider", ["google_drive", "google_calendar"]);
  const own = data?.find((row) => row.provider === provider);
  if (own?.refresh_token && data!.length === 1) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(own.refresh_token)}`, { method: "POST" }).catch(() => {});
  }
  await supabase.from("integrations").delete().eq("provider", provider);
}
