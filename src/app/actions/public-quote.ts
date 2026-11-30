"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function signQuote(_: unknown, formData: FormData) {
  const token = String(formData.get("token"));
  const name = String(formData.get("signed_by") ?? "").trim();
  const formula = String(formData.get("formula") ?? "");
  const agree = String(formData.get("agree") ?? "").trim().toLowerCase();
  if (!name) return { error: "Indiquez votre nom et votre fonction." };
  if (!["A", "B"].includes(formula)) return { error: "Choisissez une formule (A ou B)." };
  if (agree !== "bon pour accord") return { error: "Recopiez la mention « Bon pour accord »." };

  const h = await headers();
  const db = await createClient();
  const { data, error } = await db.rpc("sign_public_quote", {
    p_token: token, p_name: name, p_formula: formula, p_ip: h.get("x-forwarded-for")?.split(",")[0] ?? null,
  });
  if (error) return { error: "Signature impossible, réessayez." };
  if (data?.error) return { error: data.error as string };
  revalidatePath(`/d/${token}`);
  return { ok: true };
}
