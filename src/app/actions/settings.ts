"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const TEXT = ["trade_name", "owner_name", "tagline", "brand_initials", "address", "siret", "email", "phone", "website", "iban", "vat_mention", "payment_terms", "late_penalty_text", "default_delivery_text", "default_notes", "brand_color", "brand_dark"];

export async function saveSettings(formData: FormData) {
  const db = await createClient();
  const patch: Record<string, unknown> = {};
  for (const k of TEXT) if (formData.has(k)) patch[k] = String(formData.get(k) ?? "") || null;
  patch.deposit_pct = Number(formData.get("deposit_pct") || 50);
  patch.quote_validity_days = Number(formData.get("quote_validity_days") || 30);
  await db.from("business_settings").update(patch).eq("id", 1);
  revalidatePath("/parametres");
}

export async function saveCatalogItem(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id") ?? "");
  const row = {
    name: String(formData.get("name")),
    description: String(formData.get("description") ?? "") || null,
    unit_price: Number(formData.get("unit_price") || 0),
    price_max: formData.get("price_max") ? Number(formData.get("price_max")) : null,
    active: formData.get("active") === "on",
  };
  if (id) await db.from("catalog_items").update(row).eq("id", id);
  else await db.from("catalog_items").insert({
    ...row, code: String(formData.get("code") || row.name).toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
    kind: String(formData.get("kind") || "option"), unit: String(formData.get("unit") || "forfait"), position: 50,
  });
  revalidatePath("/parametres");
}
