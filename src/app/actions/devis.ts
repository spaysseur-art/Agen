"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { generateQuote, verifyQuote, buildFormulas } from "@/lib/agents/devis";

export async function createQuoteFromBrief(_: unknown, formData: FormData) {
  const db = await createClient();
  const brief = String(formData.get("brief") ?? "").trim();
  if (brief.length < 15) return { error: "Décris un peu plus la demande du client." };

  let clientId = String(formData.get("client_id") ?? "") || null;
  let clientInfo: Record<string, unknown> | undefined;
  if (!clientId) {
    const name = String(formData.get("client_name") ?? "").trim();
    if (name) {
      const row = {
        name,
        company: String(formData.get("client_company") ?? "") || null,
        email: String(formData.get("client_email") ?? "") || null,
        phone: String(formData.get("client_phone") ?? "") || null,
        address: String(formData.get("client_address") ?? "") || null,
        siret: String(formData.get("client_siret") ?? "") || null,
        source: "devis",
      };
      const { data } = await db.from("clients").insert(row).select("id").single();
      clientId = data?.id ?? null;
      clientInfo = row;
    }
  } else {
    const { data } = await db.from("clients").select("name, company, address, siret").eq("id", clientId).single();
    clientInfo = data ?? undefined;
  }

  let quoteId: string;
  try {
    const res = await generateQuote(db, { brief, clientId, clientInfo });
    quoteId = res.quoteId;
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  revalidatePath("/devis"); revalidatePath("/");
  redirect(`/devis/${quoteId}`);
}

export async function reverifyQuote(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  await db.from("quotes").update({ status: "to_verify" }).eq("id", id);
  await verifyQuote(db, id);
  revalidatePath(`/devis/${id}`); revalidatePath("/validations");
}

type LineInput = { label: string; description: string; quantity: number; unit: string; unit_price: number; discount_pct: number };

export async function saveQuote(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  const lines = JSON.parse(String(formData.get("lines") ?? "[]")) as LineInput[];
  const excluded = JSON.parse(String(formData.get("excluded_options") ?? "[]"));

  await db.from("quotes").update({
    title: String(formData.get("title") ?? ""),
    delivery_text: String(formData.get("delivery_text") ?? "") || null,
    notes: String(formData.get("notes") ?? "") || null,
    estimated_days: formData.get("estimated_days") ? Number(formData.get("estimated_days")) : null,
    excluded_options: excluded,
    status: "draft",
  }).eq("id", id);

  await db.from("quote_lines").delete().eq("quote_id", id);
  if (lines.length) {
    await db.from("quote_lines").insert(lines.map((l, i) => ({
      quote_id: id, position: i + 1, label: l.label, description: l.description || null,
      quantity: Number(l.quantity) || 1, unit: l.unit || "forfait", unit_price: Number(l.unit_price) || 0, discount_pct: Number(l.discount_pct) || 0,
    })));
  }
  const [{ data: q }, { data: hosting }] = await Promise.all([
    db.from("quotes").select("total").eq("id", id).single(),
    db.from("catalog_items").select("unit_price").eq("code", "HEBERGEMENT_GERE").maybeSingle(),
  ]);
  await db.from("quotes").update({ formulas: buildFormulas(Number(q?.total ?? 0), Number(hosting?.unit_price ?? 35)) }).eq("id", id);

  if (formData.get("then") === "verify") await verifyQuote(db, id);
  revalidatePath(`/devis/${id}`); revalidatePath("/devis");
}

export async function setQuoteStatus(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  await db.from("quotes").update({ status, ...(status === "sent" ? { sent_at: new Date().toISOString() } : {}) }).eq("id", id);
  if (status === "sent") {
    await db.from("approvals").update({ status: "approved", decided_at: new Date().toISOString(), decision_comment: "Marqué envoyé" }).eq("entity_id", id).eq("status", "pending");
  }
  revalidatePath(`/devis/${id}`); revalidatePath("/devis"); revalidatePath("/validations"); revalidatePath("/");
}
