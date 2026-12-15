import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { connectWithCode } from "@/lib/google/drive";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (status: string) => NextResponse.redirect(new URL(`/ajustes?drive=${status}#integraciones`, request.url));

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.redirect(new URL("/login", request.url));

  const jar = await cookies();
  const expected = jar.get("drive_oauth_state")?.value;
  jar.delete({ name: "drive_oauth_state", path: "/api/integrations/google-drive" });

  if (url.searchParams.get("error")) return back("cancelado");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || !expected || state !== expected) return back("estado-invalido");

  try {
    await connectWithCode(code, url.origin);
    return back("conectado");
  } catch (e) {
    console.error("[drive] callback", (e as Error).message);
    return back("error");
  }
}
