import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { searchSirene, searchOsm, type Candidate } from "./sources";
import { auditWebsite } from "./audit";
import { buildEmail, sendWithBrevo } from "./brevo";
import { runAgent, notify } from "@/lib/agents/engine";
import { getApiKey } from "@/lib/keys";

export type StepResult = { ok: boolean; message: string; count?: number; details?: unknown };

const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };

export async function event(db: SupabaseClient, prospectId: string, kind: string, message: string, data?: unknown) {
  await db.from("prospect_events").insert({ prospect_id: prospectId, kind, message, data: data ?? null });
}

/** Insère les candidats inconnus dans la base prospects (dédoublonnage SIRET / source). */
export async function saveCandidates(db: SupabaseClient, campaignId: string | null, cands: Candidate[]) {
  let added = 0;
  const { data: blocked } = await db.from("unsubscribes").select("email");
  const blockedSet = new Set((blocked ?? []).map((b: any) => b.email));
  for (const c of cands) {
    if (!c.company) continue;
    if (c.email && blockedSet.has(c.email.toLowerCase())) continue;
    if (c.siret) {
      const { data: ex } = await db.from("prospects").select("id").eq("siret", c.siret).maybeSingle();
      if (ex) continue;
    }
    const { data: ex2 } = await db.from("prospects").select("id").eq("source", c.source).eq("source_ref", c.source_ref).maybeSingle();
    if (ex2) continue;
    // même nom + même ville déjà présent (autre source)
    if (c.city) {
      const { data: ex3 } = await db.from("prospects").select("id").ilike("company", c.company).ilike("city", c.city).maybeSingle();
      if (ex3) continue;
    }
    const { data: row, error } = await db.from("prospects").insert({
      campaign_id: campaignId, ...c, email: c.email?.toLowerCase() ?? null,
      has_website: c.website ? true : c.source === "osm" ? false : null, status: "nouveau",
    }).select("id").single();
    if (!error && row) { added++; await event(db, row.id, "cree", `Trouvé via ${c.source === "sirene" ? "l'annuaire officiel" : "OpenStreetMap"}`); }
  }
  return added;
}

/** Étape 1 : collecte de nouveaux prospects pour une campagne. */
export async function collect(db: SupabaseClient, campaignId: string, target = 25): Promise<StepResult> {
  const { data: c } = await db.from("campaigns").select("*").eq("id", campaignId).single();
  if (!c) return { ok: false, message: "Campagne introuvable" };
  const cursor = { ...(c.cursor ?? {}) } as Record<string, number>;
  const sectors: string[] = c.sectors?.length ? c.sectors : [""];
  let added = 0; const errors: string[] = [];

  outer: for (const dept of c.departments as string[]) {
    for (const sector of sectors) {
      if (added >= target) break outer;
      if ((c.sources as string[]).includes("osm") && sector) {
        const key = `osm:${dept}:${sector}`;
        if (!cursor[key]) {
          try {
            const { candidates } = await searchOsm({ sector, department: dept, limit: 80, onlyWithContact: true });
            added += await saveCandidates(db, campaignId, candidates.slice(0, target - added + 10));
            cursor[key] = 1;
          } catch (e) { errors.push(`OSM ${dept}/${sector} : ${e instanceof Error ? e.message : e}`); }
        }
      }
      if (added >= target) break outer;
      if ((c.sources as string[]).includes("sirene")) {
        const nafs: (string | undefined)[] = c.naf_codes?.length ? c.naf_codes : [undefined];
        for (const naf of nafs) {
          const key = `sirene:${dept}:${sector}:${naf ?? ""}`;
          const page = (cursor[key] ?? 0) + 1;
          if (page > 20) continue;
          try {
            const { candidates } = await searchSirene({ query: sector || undefined, department: dept, naf, page, perPage: 20 });
            added += await saveCandidates(db, campaignId, candidates);
            cursor[key] = page;
          } catch (e) { errors.push(`Annuaire ${dept}/${sector} : ${e instanceof Error ? e.message : e}`); }
          if (added >= target) break outer;
        }
      }
    }
  }
  await db.from("campaigns").update({ cursor }).eq("id", campaignId);
  return { ok: errors.length === 0 || added > 0, message: `${added} nouveau(x) prospect(s) ajouté(s)${errors.length ? ` — ${errors.length} source(s) en erreur` : ""}`, count: added, details: errors };
}

/** Étape 2 : audit des sites et recherche d'emails. */
export async function enrich(db: SupabaseClient, limit = 12): Promise<StepResult> {
  const { data: list } = await db.from("prospects").select("*").eq("status", "nouveau").is("audit", null).order("created_at").limit(limit);
  let done = 0;
  for (const p of list ?? []) {
    if (p.website) {
      const audit = await auditWebsite(p.website);
      const patch: Record<string, unknown> = { audit, has_website: audit.reachable };
      if (!p.email && audit.emails[0]) patch.email = audit.emails[0];
      if (!p.phone && audit.phones[0]) patch.phone = audit.phones[0];
      await db.from("prospects").update(patch).eq("id", p.id);
      await event(db, p.id, "audit", audit.summary, { issues: audit.issues });
    } else {
      await db.from("prospects").update({ audit: { reachable: false, issues: ["Aucun site web trouvé"], summary: "Aucun site web trouvé", emails: [], phones: [] }, has_website: false }).eq("id", p.id);
      await event(db, p.id, "audit", "Aucun site web trouvé");
    }
    done++;
  }
  return { ok: true, message: `${done} prospect(s) analysé(s)`, count: done };
}

/** Étape 3 : qualification par l'agent (score 0-100). */
export async function qualify(db: SupabaseClient, limit = 15): Promise<StepResult> {
  const { data: list } = await db.from("prospects").select("id, company, activity, naf, city, legal_form, created_year, employees, website, has_website, email, phone, audit").eq("status", "nouveau").not("audit", "is", null).limit(limit);
  if (!list?.length) return { ok: true, message: "Aucun prospect à qualifier", count: 0 };
  const { output } = await runAgent<{ results: { id: string; score: number; reason: string }[] }>(db, {
    slug: "prospection", trigger: "qualification",
    task: 'Qualifie chaque prospect selon ta skill (score 0-100 + raison en une phrase). Réponds uniquement : {"results":[{"id":"...","score":0,"reason":"..."}]}',
    input: { prospects: list.map((p: any) => ({ ...p, audit: p.audit ? { summary: p.audit.summary, issues: p.audit.issues } : null })) },
    maxTokens: 4000,
  });
  let n = 0;
  for (const r of output?.results ?? []) {
    const status = r.score < 30 ? "ecarte" : "qualifie";
    await db.from("prospects").update({ score: Math.round(r.score), score_reason: r.reason, status }).eq("id", r.id);
    await event(db, r.id, "statut", `Score ${Math.round(r.score)}/100 — ${r.reason}`);
    n++;
  }
  return { ok: true, message: `${n} prospect(s) qualifié(s)`, count: n };
}

async function sentToday(db: SupabaseClient, firstContactOnly = true) {
  let q = db.from("prospect_emails").select("id", { count: "exact", head: true }).eq("status", "envoye").gte("sent_at", startOfDay());
  if (firstContactOnly) q = q.eq("step", 0);
  const { count } = await q;
  return count ?? 0;
}

/** Étape 4 : rédaction des emails (premiers contacts dans la limite du jour + relances dues). */
export async function draft(db: SupabaseClient, campaignId?: string): Promise<StepResult> {
  const { data: camp } = campaignId ? await db.from("campaigns").select("*").eq("id", campaignId).single() : { data: null };
  const daily = camp?.daily_limit ?? 10;
  const { count: pendingDrafts } = await db.from("prospect_emails").select("id", { count: "exact", head: true }).eq("step", 0).in("status", ["brouillon", "approuve"]);
  const quota = Math.max(0, daily - (await sentToday(db)) - (pendingDrafts ?? 0));

  let firsts: any[] = [];
  if (quota > 0) {
    let q = db.from("prospects").select("*").eq("status", "qualifie").not("email", "is", null).order("score", { ascending: false }).limit(quota);
    if (campaignId) q = q.eq("campaign_id", campaignId);
    firsts = (await q).data ?? [];
  }
  // Relances dues
  const { data: contacted } = await db.from("prospects").select("*, prospect_emails(step, status, sent_at)").in("status", ["contacte", "relance"]).limit(50);
  const followups: { p: any; step: number }[] = [];
  for (const p of contacted ?? []) {
    const c = camp ?? (p.campaign_id ? (await db.from("campaigns").select("followups, followup_days").eq("id", p.campaign_id).single()).data : null);
    const max = c?.followups ?? 2; const days: number[] = c?.followup_days ?? [4, 10];
    const emails = (p.prospect_emails ?? []) as any[];
    if (emails.some((e) => ["brouillon", "approuve"].includes(e.status))) continue;
    const sent = emails.filter((e) => e.status === "envoye").sort((a, b) => b.step - a.step);
    const first = emails.find((e) => e.step === 0 && e.status === "envoye");
    if (!sent.length || !first) continue;
    const next = sent[0].step + 1;
    if (next > max) continue;
    const due = new Date(first.sent_at).getTime() + (days[next - 1] ?? 7) * 86400000;
    if (Date.now() >= due) followups.push({ p, step: next });
  }
  if (!firsts.length && !followups.length) return { ok: true, message: quota === 0 ? "Limite du jour atteinte ou emails déjà en attente" : "Aucun prospect qualifié avec email", count: 0 };

  const { data: s } = await db.from("business_settings").select("trade_name, website, phone").eq("id", 1).single();
  const items = [
    ...firsts.map((p) => ({ id: p.id, type: "premier_contact", step: 0, p })),
    ...followups.map(({ p, step }) => ({ id: p.id, type: `relance_${step}`, step, p })),
  ];
  const { output, agent } = await runAgent<{ emails: { id: string; type: string; subject: string; body: string }[] }>(db, {
    slug: "prospection", trigger: "redaction",
    task: 'Rédige un email pour chaque prospect selon ta skill (type premier_contact ou relance_N). Réponds uniquement : {"emails":[{"id":"...","type":"...","subject":"...","body":"..."}]}',
    input: {
      offre: camp?.pitch ?? "Création de site vitrine moderne à partir de 900 €, livré en ~3 semaines.",
      signature: { nom: "Arthur Picaud", activite: "Conception & développement web", ville: "Lannion", site: s?.website ?? null, telephone: s?.phone ?? null },
      prospects: items.map(({ id, type, p }) => ({ id, type, entreprise: p.company, contact: p.contact_name, ville: p.city, activite: p.activity ?? p.naf, site: p.website, audit: p.audit?.summary, score_reason: p.score_reason })),
    },
    maxTokens: 6000,
  });
  const auto = agent.mode === "autonome";
  let n = 0;
  for (const e of output?.emails ?? []) {
    const item = items.find((i) => i.id === e.id && i.type === e.type) ?? items.find((i) => i.id === e.id);
    if (!item) continue;
    await db.from("prospect_emails").insert({ prospect_id: e.id, campaign_id: item.p.campaign_id, step: item.step, subject: e.subject, body: e.body, status: auto ? "approuve" : "brouillon" });
    if (item.step === 0) await db.from("prospects").update({ status: "a_contacter" }).eq("id", e.id);
    await event(db, e.id, "email", `${item.step === 0 ? "Premier email" : `Relance ${item.step}`} rédigé`);
    n++;
  }
  if (n && !auto) {
    await db.from("approvals").insert({ agent_id: agent.id, kind: "emails_prospection", title: `${n} email(s) de prospection à valider`, summary: "Relis, modifie si besoin, puis approuve l'envoi.", entity_type: "prospect_emails" });
  }
  return { ok: true, message: `${n} email(s) rédigé(s)${auto ? " et approuvé(s) automatiquement" : ", à valider"}`, count: n };
}

/** Étape 5 : envoi des emails approuvés (Brevo) dans la limite du jour. */
export async function sendApproved(db: SupabaseClient, origin: string): Promise<StepResult> {
  const { data: s } = await db.from("business_settings").select("*").eq("id", 1).single();
  if (s?.send_mode !== "brevo") return { ok: true, message: "Mode d'envoi Gmail manuel : utilise les boutons « Ouvrir dans Gmail »", count: 0 };
  const key = await getApiKey(db, "BREVO_API_KEY");
  if (!key) return { ok: false, message: "Clé Brevo manquante : ajoute-la dans Paramètres > Clés API" };
  if (!s.sender_email) return { ok: false, message: "Adresse d'expéditeur manquante dans Paramètres" };

  const { data: list } = await db.from("prospect_emails").select("*, prospects(*)").eq("status", "approuve").order("step", { ascending: false }).limit(40);
  const { data: blocked } = await db.from("unsubscribes").select("email");
  const blockedSet = new Set((blocked ?? []).map((b: any) => b.email));
  let firstQuota = 10 - (await sentToday(db));
  const { data: camp } = await db.from("campaigns").select("daily_limit").order("created_at").limit(1).maybeSingle();
  if (camp?.daily_limit) firstQuota = camp.daily_limit - (await sentToday(db));
  let sent = 0; const errors: string[] = [];

  for (const e of list ?? []) {
    const p = e.prospects;
    if (!p?.email || blockedSet.has(p.email.toLowerCase()) || p.status === "desinscrit") {
      await db.from("prospect_emails").update({ status: "annule", error: "Destinataire désinscrit ou sans email" }).eq("id", e.id); continue;
    }
    if (e.step === 0 && firstQuota <= 0) continue;
    const unsubscribeUrl = `${origin}/u/${p.unsubscribe_token}`;
    const legal = `${s.owner_name ?? "Arthur Picaud EI"} — SIRET ${s.siret ?? ""} — ${s.address ?? ""}`;
    const { text, html } = buildEmail(e.body, { unsubscribeUrl, legal });
    try {
      const id = await sendWithBrevo(key, { senderName: s.sender_name ?? "Arthur Picaud", senderEmail: s.sender_email, replyTo: s.reply_to_email ?? undefined, to: p.email, toName: p.contact_name ?? undefined, subject: e.subject, text, html, unsubscribeUrl });
      await db.from("prospect_emails").update({ status: "envoye", sent_at: new Date().toISOString(), provider_id: id, sent_via: "brevo", error: null }).eq("id", e.id);
      await db.from("prospects").update({ status: e.step === 0 ? "contacte" : "relance", last_contact_at: new Date().toISOString() }).eq("id", p.id);
      await event(db, p.id, "email_envoye", `${e.step === 0 ? "Premier email" : `Relance ${e.step}`} envoyé : « ${e.subject} »`);
      sent++; if (e.step === 0) firstQuota--;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await db.from("prospect_emails").update({ status: "echec", error: msg }).eq("id", e.id);
      errors.push(`${p.company} : ${msg}`);
    }
  }
  if (errors.length) await notify(db, { level: "error", title: `Prospection : ${errors.length} envoi(s) en échec`, body: errors.slice(0, 3).join(" | "), link: "/prospects?vue=emails" });
  return { ok: errors.length === 0, message: `${sent} email(s) envoyé(s)${errors.length ? `, ${errors.length} échec(s)` : ""}`, count: sent, details: errors };
}
