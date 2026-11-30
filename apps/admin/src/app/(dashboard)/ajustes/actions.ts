"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: boolean };

const text = (fd: FormData, key: string) => {
  const v = String(fd.get(key) ?? "").trim();
  return v === "" ? null : v;
};

export async function saveProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const legal_name = text(fd, "legal_name");
  // El documento es opcional: no se imprime en los presupuestos (la columna no admite null)
  const document_number = text(fd, "document_number") ?? "";
  if (!legal_name) return { error: "El nombre es obligatorio." };
  // NIT: solo dígitos (los puntos se quitan) y, opcional, «-» + dígito de verificación
  const nit = text(fd, "nit")?.replace(/[.\s]/g, "") ?? null;
  if (nit && !/^\d{6,12}(-\d)?$/.test(nit)) return { error: "El NIT debe ser como 1234567890-1 (con el dígito de verificación)." };

  const supabase = await createClient();
  const { error } = await supabase.from("business_profile").upsert({
    id: true,
    legal_name,
    document_number,
    nit,
    trade_name: text(fd, "trade_name"),
    document_type: text(fd, "document_type") ?? "CC",
    email: text(fd, "email"),
    phone: text(fd, "phone"),
    city: text(fd, "city"),
    website: text(fd, "website"),
    payment_methods: text(fd, "payment_methods"),
    default_payment_terms: text(fd, "default_payment_terms"),
  });
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return { ok: true };
}
