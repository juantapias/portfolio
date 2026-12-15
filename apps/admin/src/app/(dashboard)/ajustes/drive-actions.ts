"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { disconnectDrive } from "@/lib/google/drive";

/** Desconecta Google Drive (revoca el acceso). Los archivos se quedan en tu Drive. */
export async function disconnectGoogleDrive() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return;
  await disconnectDrive();
  revalidatePath("/ajustes");
}
