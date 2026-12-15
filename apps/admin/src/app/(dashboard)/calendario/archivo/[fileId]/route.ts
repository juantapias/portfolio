import { createClient } from "@/lib/supabase/server";
import { fetchThumbnail } from "@/lib/google/drive";

/** Miniatura de un archivo de Drive (Google exige el token; el navegador no lo tiene) */
export async function GET(request: Request, { params }: RouteContext<"/calendario/archivo/[fileId]">) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response("unauthorized", { status: 401 });

  const { fileId } = await params;
  if (!/^[\w-]{10,}$/.test(fileId)) return new Response("bad id", { status: 400 });
  const size = Math.min(Math.max(Number(new URL(request.url).searchParams.get("s")) || 480, 64), 1600);

  try {
    const res = await fetchThumbnail(fileId, size);
    if (!res) return new Response(null, { status: 404 });
    return new Response(res.body, {
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "image/jpeg",
        // Privada: solo en el navegador del admin, una hora
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
