import { getAvailableSlots } from "@/lib/google/calendar";
import { ALLOWED_ORIGINS, cors } from "@/lib/public-api";

/**
 * Horarios libres para /videollamada/. Solo devuelve horas de inicio: nunca qué hay en el
 * calendario. `live: false` = sin Google Calendar; la web ofrece el horario base como solicitud.
 */

const TTL_MS = 30_000;
let cache: { at: number; slots: Date[] | null } | null = null;

export async function GET(request: Request) {
  const origin = request.headers.get("origin");
  const headers = { ...cors(origin), "Cache-Control": "no-store" };
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return Response.json({ error: "origin_not_allowed" }, { status: 403, headers });

  // `fresh` tras un choque de horarios: la caché aún tendría la hora recién ocupada
  const fresh = new URL(request.url).searchParams.has("fresh");
  if (!cache || Date.now() - cache.at > (fresh ? 2_000 : TTL_MS)) {
    try {
      cache = { at: Date.now(), slots: await getAvailableSlots() };
    } catch (e) {
      console.error("[slots]", (e as Error).message);
      cache = { at: Date.now(), slots: null };
    }
  }
  return Response.json({ live: cache.slots !== null, slots: cache.slots ?? [] }, { headers });
}
