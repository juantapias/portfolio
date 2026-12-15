import { sendContentReminders } from "@/lib/jobs/content-reminders";

/**
 * Recordatorios del calendario de contenido. Lo llama Supabase (pg_cron + pg_net)
 * cada 10 minutos con `Authorization: Bearer <CRON_SECRET>`; ver la migración 0009.
 */
export const maxDuration = 30;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await sendContentReminders();
  return Response.json(result, { status: "error" in result ? 500 : 200 });
}
