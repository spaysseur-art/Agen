"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { collect, enrich, qualify, draft, sendApproved, event, type StepResult } from "@/lib/prospection/pipeline";

async function origin() {
  const h = await headers();
  return process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

export async function runProspectionStep(step: string, campaignId: string): Promise<StepResult> {
  const db = await createClient();
  try {
    const { data: agent } = await db.from("agents").select("status").eq("slug", "prospection").single();
    if (agent?.status !== "active") return { ok: false, message: "L'agent Prospection est en pause ou désactivé." };
    let r: StepResult;
    switch (step) {
      case "collect": r = await collect(db, campaignId, 25); break;
      case "enrich": r = await enrich(db, 12); break;
      case "qualify": r = await qualify(db, 15); break;
      case "draft": r = await draft(db, campaignId); break;
      case "send": r = await sendApproved(db, await origin()); break;
      default: r = { ok: false, message: "Étape inconnue" };
    }
    await db.from("agent_logs").insert({ agent_id: (await db.from("agents").select("id").eq("slug", "prospection").single()).data?.id, level: r.ok ? "info" : "warn", message: `Prospection · ${step} : ${r.message}`, data: r.details ?? null });
    revalidatePath("/prospects");
    return r;
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export async function saveCampaign(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id") ?? "");
  const list = (k: string) => String(formData.get(k) ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const row = {
    name: String(formData.get("name") ?? "Campagne"),
    departments: formData.getAll("departments").map(String),
    sectors: list("sectors"),
    naf_codes: list("naf_codes"),
    segment: String(formData.get("segment") ?? "") || null,
    sources: formData.getAll("sources").map(String),
    pitch: String(formData.get("pitch") ?? "") || null,
    daily_limit: Number(formData.get("daily_limit") || 10),
    followups: Number(formData.get("followups") || 2),
    active: formData.get("active") === "on",
  };
  if (id) await db.from("campaigns").update(row).eq("id", id);
  else await db.from("campaigns").insert(row);
  revalidatePath("/prospects");
}

export async function addProspect(formData: FormData) {
  const db = await createClient();
  const get = (k: string) => String(formData.get(k) ?? "").trim() || null;
  const { data } = await db.from("prospects").insert({
    company: get("company") ?? "Sans nom", contact_name: get("contact_name"), email: get("email")?.toLowerCase(), phone: get("phone"),
    website: get("website"), city: get("city"), activity: get("activity"), notes: get("notes"), source: "manuel", status: "nouveau",
    campaign_id: get("campaign_id"),
  }).select("id").single();
  if (data) await event(db, data.id, "cree", "Ajouté manuellement");
  revalidatePath("/prospects");
}

/** Import CSV : en-têtes acceptés entreprise/company, email, telephone/phone, site/website, ville/city, contact, activite. */
export async function importCsv(_: unknown, formData: FormData) {
  const db = await createClient();
  const file = formData.get("file");
  const text = file && typeof file === "object" && "text" in file ? await (file as File).text() : String(formData.get("csv") ?? "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { error: "Fichier vide ou sans en-têtes." };
  const sep = lines[0].includes(";") ? ";" : ",";
  const head = lines[0].split(sep).map((h) => h.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
  const idx = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const map = { company: idx("entreprise", "company", "nom", "societe"), email: idx("email", "mail", "e-mail"), phone: idx("telephone", "phone", "tel"), website: idx("site", "website", "site web"), city: idx("ville", "city"), contact_name: idx("contact", "dirigeant", "nom contact"), activity: idx("activite", "secteur", "activity") };
  if (map.company < 0) return { error: "Colonne « entreprise » introuvable." };
  let n = 0;
  for (const line of lines.slice(1)) {
    const cols = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const v = (i: number) => (i >= 0 ? cols[i] || null : null);
    if (!v(map.company)) continue;
    const { data, error } = await db.from("prospects").insert({
      company: v(map.company), email: v(map.email)?.toLowerCase() ?? null, phone: v(map.phone), website: v(map.website), city: v(map.city),
      contact_name: v(map.contact_name), activity: v(map.activity), source: "import", source_ref: `${v(map.company)}|${v(map.city) ?? ""}`, status: "nouveau",
    }).select("id").single();
    if (!error && data) { n++; await event(db, data.id, "cree", "Importé depuis un CSV"); }
  }
  revalidatePath("/prospects");
  return { ok: true, message: `${n} prospect(s) importé(s)` };
}

export async function emailAction(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  const action = String(formData.get("action"));
  const subject = formData.get("subject"); const body = formData.get("body");
  const patch: Record<string, unknown> = {};
  if (subject != null) patch.subject = String(subject);
  if (body != null) patch.body = String(body);
  if (action === "approve") patch.status = "approuve";
  if (action === "reject") patch.status = "annule";
  if (action === "sent_gmail") Object.assign(patch, { status: "envoye", sent_at: new Date().toISOString(), sent_via: "gmail" });
  const { data: e } = await db.from("prospect_emails").update(patch).eq("id", id).select("prospect_id, step, subject").single();
  if (e && action === "sent_gmail") {
    await db.from("prospects").update({ status: e.step === 0 ? "contacte" : "relance", last_contact_at: new Date().toISOString() }).eq("id", e.prospect_id);
    await event(db, e.prospect_id, "email_envoye", `Envoyé depuis Gmail : « ${e.subject} »`);
  }
  if (e && action === "reject") {
    await db.from("prospects").update({ status: "qualifie" }).eq("id", e.prospect_id).eq("status", "a_contacter");
  }
  revalidatePath("/prospects");
}

export async function approveAllDrafts() {
  const db = await createClient();
  await db.from("prospect_emails").update({ status: "approuve" }).eq("status", "brouillon");
  await db.from("approvals").update({ status: "approved", decided_at: new Date().toISOString() }).eq("kind", "emails_prospection").eq("status", "pending");
  revalidatePath("/prospects"); revalidatePath("/validations");
}

export async function setProspectStatus(id: string, status: string) {
  const db = await createClient();
  await db.from("prospects").update({ status }).eq("id", id);
  await event(db, id, "statut", `Statut changé : ${status}`);
  if (status === "repondu" || status === "desinscrit" || status === "perdu") {
    await db.from("prospect_emails").update({ status: "annule" }).eq("prospect_id", id).in("status", ["brouillon", "approuve"]);
  }
  revalidatePath("/prospects"); revalidatePath("/pipeline"); revalidatePath(`/prospects/${id}`);
}

export async function setProspectStatusForm(formData: FormData) {
  await setProspectStatus(String(formData.get("id")), String(formData.get("status")));
}

export async function updateProspect(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  const get = (k: string) => String(formData.get(k) ?? "").trim() || null;
  await db.from("prospects").update({
    company: get("company") ?? "Sans nom", contact_name: get("contact_name"), contact_role: get("contact_role"), email: get("email")?.toLowerCase(),
    phone: get("phone"), website: get("website"), address: get("address"), city: get("city"), notes: get("notes"),
  }).eq("id", id);
  const note = get("new_note");
  if (note) await event(db, id, "note", note);
  revalidatePath(`/prospects/${id}`);
}

export async function convertToClient(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  const { data: p } = await db.from("prospects").select("*").eq("id", id).single();
  if (!p) return;
  let clientId = p.client_id;
  if (!clientId) {
    const { data: c } = await db.from("clients").insert({
      name: p.contact_name ?? p.company, company: p.contact_name ? p.company : null, email: p.email, phone: p.phone,
      address: p.address, siret: p.siret, website: p.website, source: "prospection",
    }).select("id").single();
    clientId = c?.id;
    await db.from("prospects").update({ client_id: clientId, status: "devis" }).eq("id", id);
    await event(db, id, "statut", "Converti en client, devis à préparer");
  }
  redirect(`/devis/nouveau?client=${clientId}`);
}

export async function saveApiKey(formData: FormData) {
  const db = await createClient();
  const name = String(formData.get("name"));
  const value = String(formData.get("value") ?? "").trim();
  if (!value) await db.from("api_keys").delete().eq("name", name);
  else await db.from("api_keys").upsert({ name, value, updated_at: new Date().toISOString() });
  revalidatePath("/parametres");
}

export async function saveSendingSettings(formData: FormData) {
  const db = await createClient();
  await db.from("business_settings").update({
    send_mode: String(formData.get("send_mode") ?? "brevo"),
    sender_name: String(formData.get("sender_name") ?? "") || null,
    sender_email: String(formData.get("sender_email") ?? "").trim().toLowerCase() || null,
    reply_to_email: String(formData.get("reply_to_email") ?? "").trim().toLowerCase() || null,
  }).eq("id", 1);
  revalidatePath("/parametres");
}

export async function unsubscribe(token: string) {
  const db = await createClient();
  const { data } = await db.rpc("unsubscribe_prospect", { p_token: token });
  return data as { ok?: boolean; error?: string; company?: string } | null;
}
