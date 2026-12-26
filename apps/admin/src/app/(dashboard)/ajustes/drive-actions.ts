"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { disconnectCalendar } from "@/lib/google/calendar";
import { disconnectDrive } from "@/lib/google/drive";

/** Desconecta Google Drive (revoca el acceso). Los archivos se quedan en tu Drive. */
export async function disconnectGoogleDrive() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return;
  await disconnectDrive();
  revalidatePath("/ajustes");
}

/** Desconecta Google Calendar. Las citas ya creadas se quedan en tu calendario. */
export async function disconnectGoogleCalendar() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return;
  await disconnectCalendar();
  revalidatePath("/ajustes");
}
