import "server-only";
import { randomUUID } from "node:crypto";
import { CALL_SCHEDULE, getCallSlots } from "@portfolio/types/call-slots";
import { createAdminClient } from "@/lib/supabase/server";
import { GoogleAuthError, disconnectGoogle, isOAuthConfigured, tokenRequest } from "@/lib/google/oauth";

/**
 * Google Calendar para las videollamadas de la web: lee solo libre/ocupado del
 * calendario principal y crea el evento con Meet e invitación al cliente.
 */

const SERVICE = "Google Calendar";
const PROVIDER = "google_calendar";
const API = "https://www.googleapis.com/calendar/v3";
const EVENTS_SCOPE = "https://www.googleapis.com/auth/calendar.events.owned";
const FREEBUSY_SCOPE = "https://www.googleapis.com/auth/calendar.freebusy";
const SLOT_MS = CALL_SCHEDULE.minutes * 60_000;
/** Una reserva sin evento en el calendario se da por abandonada (o cancelada) pasado este tiempo */
const HOLD_MS = 2 * 60_000;
/** Citas futuras por email, para que nadie llene la agenda ni envíe invitaciones en masa */
const MAX_PER_EMAIL = 2;

export const isCalendarConfigured = isOAuthConfigured;
export const redirectUri = (origin: string) => `${origin}/api/integrations/google-calendar/callback`;

export function getAuthUrl(state: string, origin: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: [EVENTS_SCOPE, FREEBUSY_SCOPE, "openid", "email"].join(" "),
    access_type: "offline",
    prompt: "consent", // garantiza un refresh token nuevo al reconectar
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Intercambia el `code` del callback y guarda la conexión */
export async function connectWithCode(code: string, origin: string) {
  const t = await tokenRequest(SERVICE, { code, grant_type: "authorization_code", redirect_uri: redirectUri(origin) });
  const scopes = t.scope.split(" ");
  // Google deja desmarcar permisos uno a uno en la pantalla de consentimiento
  if (![EVENTS_SCOPE, FREEBUSY_SCOPE].every((s) => scopes.includes(s))) throw new Error("No se concedieron los permisos de Calendar.");
  if (!t.refresh_token) throw new Error("Google no devolvió el refresh token.");

  const me = (await (
    await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${t.access_token}` } })
  ).json()) as { sub: string; email?: string };

  const { error } = await createAdminClient().from("integrations").upsert({
    provider: PROVIDER,
    account_id: me.sub,
    account_name: me.email ?? null,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    refresh_expires_at: null,
    scopes,
    connected_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function getCalendarConnection() {
  const { data } = await createAdminClient()
    .from("integrations")
    .select("account_name, connected_at")
    .eq("provider", PROVIDER)
    .maybeSingle();
  return data as { account_name: string | null; connected_at: string } | null;
}

export const disconnectCalendar = () => disconnectGoogle(PROVIDER);

/** Access token vigente, o null si Calendar no está conectado */
async function getAccessToken() {
  if (!isCalendarConfigured()) return null;
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("integrations")
    .select("access_token, refresh_token, expires_at")
    .eq("provider", PROVIDER)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  if (new Date(data.expires_at).getTime() - Date.now() > 5 * 60_000) return data.access_token as string;

  const fresh = await tokenRequest(SERVICE, { grant_type: "refresh_token", refresh_token: data.refresh_token });
  await supabase
    .from("integrations")
    .update({
      access_token: fresh.access_token,
      expires_at: new Date(Date.now() + fresh.expires_in * 1000).toISOString(),
      ...(fresh.refresh_token && { refresh_token: fresh.refresh_token }),
    })
    .eq("provider", PROVIDER);
  return fresh.access_token;
}

async function calendar<T>(token: string, method: string, path: string, body?: object): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (res.status === 401) throw new GoogleAuthError(SERVICE);
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(err?.error?.message ?? `Google Calendar ${res.status}`);
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

/** Quita los horarios que se cruzan con algo ocupado en el calendario principal */
async function onlyFree(token: string, slots: Date[]) {
  if (!slots.length) return [];
  const { calendars } = await calendar<{
    calendars: Record<string, { busy?: { start: string; end: string }[]; errors?: { reason: string }[] }>;
  }>(token, "POST", "/freeBusy", {
    timeMin: slots[0].toISOString(),
    timeMax: new Date(slots[slots.length - 1].getTime() + SLOT_MS).toISOString(),
    items: [{ id: "primary" }],
  });
  const primary = Object.values(calendars)[0];
  if (!primary || primary.errors?.length) throw new Error(`Google Calendar: ${primary?.errors?.[0].reason ?? "sin respuesta"}`);
  const busy = (primary.busy ?? []).map((b) => [Date.parse(b.start), Date.parse(b.end)]);
  return slots.filter((slot) => !busy.some(([start, end]) => slot.getTime() < end && slot.getTime() + SLOT_MS > start));
}

/** Horarios libres, o null si Calendar no está conectado */
export async function getAvailableSlots() {
  const token = await getAccessToken();
  return token ? onlyFree(token, getCallSlots()) : null;
}

export type Booking =
  | { status: "booked"; eventId: string; meetUrl: string | null }
  | { status: "taken" }
  /** Calendar sin conectar, caído o límite por email: queda como solicitud por confirmar */
  | { status: "unavailable"; reason: string | null };

export async function bookCall(slot: Date, guest: { name: string; email: string; locale: string | null }): Promise<Booking> {
  try {
    const token = await getAccessToken();
    if (!token) return { status: "unavailable", reason: null };

    // Solo horarios que ofrecemos: la hora llega del navegador
    const offered = getCallSlots().some((s) => s.getTime() === slot.getTime());
    if (!offered || !(await onlyFree(token, [slot])).length) return { status: "taken" };

    const supabase = createAdminClient();
    const at = slot.toISOString();
    const email = guest.email.toLowerCase();

    const { count, error: countError } = await supabase
      .from("call_bookings")
      .select("slot", { count: "exact", head: true })
      .eq("email", email)
      .gt("slot", new Date().toISOString());
    if (countError) throw new Error(countError.message);
    if ((count ?? 0) >= MAX_PER_EMAIL) return { status: "unavailable", reason: "este email ya tiene varias citas pendientes" };

    // El calendario dice que está libre: una reserva vieja de esta hora es de una cita cancelada.
    // La clave primaria (slot) garantiza que, de dos envíos simultáneos, solo uno la tome.
    await supabase.from("call_bookings").delete().eq("slot", at).lt("created_at", new Date(Date.now() - HOLD_MS).toISOString());
    const eventId = randomUUID().replace(/-/g, "");
    const { error } = await supabase.from("call_bookings").insert({ slot: at, email, event_id: eventId });
    if (error?.code === "23505") return { status: "taken" };
    if (error) throw new Error(error.message);

    try {
      const en = guest.locale === "en";
      // El cliente ve el evento: sin textos libres del formulario, para que nadie lo use para enviar spam
      const name = guest.name.replace(/[^\p{L}\p{M}\s'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
      const event = await calendar<{ hangoutLink?: string }>(
        token,
        "POST",
        "/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all",
        {
          id: eventId,
          summary: `${en ? "Video call" : "Videollamada"}: ${name ? `${name} / ` : ""}Juan Tapias`,
          description: en
            ? "Free call to talk about your project. Join with the Google Meet link in this invitation. If you can’t make it, decline the invitation or write to hola@juantapias.dev."
            : "Videollamada sin costo para hablar de tu proyecto. Entra con el enlace de Google Meet de esta invitación. Si no puedes asistir, recházala o escribe a hola@juantapias.dev.",
          start: { dateTime: at, timeZone: "America/Bogota" },
          end: { dateTime: new Date(slot.getTime() + SLOT_MS).toISOString(), timeZone: "America/Bogota" },
          attendees: [{ email: guest.email }],
          conferenceData: { createRequest: { requestId: eventId, conferenceSolutionKey: { type: "hangoutsMeet" } } },
        },
      );
      return { status: "booked", eventId, meetUrl: event.hangoutLink ?? null };
    } catch (e) {
      // Si Google tardó, el evento pudo quedar creado: se intenta borrar y se libera la hora
      await calendar(token, "DELETE", `/calendars/primary/events/${eventId}?sendUpdates=all`).catch(() => {});
      await supabase.from("call_bookings").delete().eq("event_id", eventId);
      throw e;
    }
  } catch (e) {
    console.error("[calendar] book", (e as Error).message);
    return { status: "unavailable", reason: (e as Error).message };
  }
}
