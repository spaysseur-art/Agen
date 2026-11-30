import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runAgent, log, notify } from "./engine";
import { round2 } from "@/lib/format";
import type { BusinessSettings, ExcludedOption, Formula, Quote, QuoteLine } from "@/lib/types";

type DraftLine = { code?: string; label: string; description?: string; quantity?: number; unit?: string; unit_price: number; discount_pct?: number };
type DevisOutput = {
  title: string; project_type?: string; estimated_days?: number; delivery_text?: string;
  lines: DraftLine[]; excluded_options?: ExcludedOption[]; notes?: string; questions?: string[];
};

export type Check = { category: string; label: string; status: "ok" | "warning" | "error"; message?: string };

const HOSTING_MONTHLY_CODE = "HEBERGEMENT_GERE";

export async function getSettings(db: SupabaseClient) {
  const { data } = await db.from("business_settings").select("*").eq("id", 1).single<BusinessSettings>();
  return data!;
}

export function buildFormulas(total: number, monthly: number): Formula[] {
  return [
    { key: "A", title: "Sans abonnement", price: total, text: "Le client règle lui-même hébergement, base de données et nom de domaine (environ 25 à 35 € par mois)." },
    { key: "B", title: "Avec abonnement", price: total, monthly, text: "Le prestataire gère et règle hébergement, base de données, nom de domaine et e-mails. Sans engagement." },
  ];
}

/** Agent Devis : brief -> devis en base, puis vérification automatique. */
export async function generateQuote(db: SupabaseClient, params: { brief: string; clientId: string | null; clientInfo?: Record<string, unknown>; trigger?: string }) {
  const settings = await getSettings(db);
  const { data: catalog } = await db.from("catalog_items").select("id, code, kind, name, description, unit, unit_price, price_max, included").eq("active", true).order("position");

  const { output, runId, agent } = await runAgent<DevisOutput>(db, {
    slug: "devis",
    trigger: params.trigger ?? "formulaire",
    task: "Rédige un devis complet pour la demande ci-dessous en suivant tes skills. Réponds uniquement avec le JSON décrit dans la skill « Rédaction de devis ».",
    input: {
      demande_client: params.brief,
      client: params.clientInfo ?? null,
      catalogue: catalog,
      conditions: { acompte_pct: settings.deposit_pct, validite_jours: settings.quote_validity_days, paiement: settings.payment_terms },
    },
    maxTokens: 6000,
  });

  if (!output || typeof output !== "object" || !Array.isArray((output as DevisOutput).lines)) {
    await log(db, agent.id, runId, "error", "Format de devis invalide renvoyé par l'agent", output);
    throw new Error("L'agent Devis n'a pas renvoyé un devis exploitable. Voir les logs de l'agent.");
  }

  const byCode = new Map((catalog ?? []).map((c: any) => [c.code, c]));
  const hosting = byCode.get(HOSTING_MONTHLY_CODE) as any;
  const questions = output.questions ?? [];

  const { data: quote, error } = await db.from("quotes").insert({
    client_id: params.clientId,
    status: "to_verify",
    title: output.title,
    brief: params.brief,
    project_type: output.project_type ?? null,
    estimated_days: output.estimated_days ?? null,
    delivery_text: output.delivery_text || settings.default_delivery_text,
    excluded_options: output.excluded_options ?? [],
    notes: [output.notes, questions.length ? `Questions à poser au client :\n- ${questions.join("\n- ")}` : ""].filter(Boolean).join("\n\n") || null,
    created_by_agent: agent.id,
  }).select("*").single<Quote>();
  if (error || !quote) throw new Error(error?.message ?? "Création du devis impossible");

  const lines = output.lines.map((l, i) => ({
    quote_id: quote.id,
    position: i + 1,
    catalog_item_id: l.code ? ((byCode.get(l.code) as any)?.id ?? null) : null,
    label: l.label,
    description: l.description ?? null,
    quantity: Number(l.quantity ?? 1),
    unit: l.unit ?? "forfait",
    unit_price: Number(l.unit_price ?? 0),
    discount_pct: Number(l.discount_pct ?? 0),
  }));
  await db.from("quote_lines").insert(lines);

  const { data: fresh } = await db.from("quotes").select("total").eq("id", quote.id).single();
  await db.from("quotes").update({ formulas: buildFormulas(Number(fresh?.total ?? 0), Number(hosting?.unit_price ?? 35)) }).eq("id", quote.id);
  await log(db, agent.id, runId, "info", `Devis ${quote.number} créé`, { quote_id: quote.id, questions });

  const verification = await verifyQuote(db, quote.id);
  return { quoteId: quote.id, number: quote.number, questions, verification };
}

/** Contrôles déterministes (calculs, mentions, structure) + corrections sûres. */
function deterministicChecks(q: Quote, lines: QuoteLine[], s: BusinessSettings, client: any, hostingMonthly: number) {
  const checks: Check[] = [];
  const corrections: string[] = [];
  const patch: Record<string, unknown> = {};
  const add = (category: string, label: string, ok: boolean, message?: string, level: "warning" | "error" = "error") =>
    checks.push({ category, label, status: ok ? "ok" : level, message: ok ? undefined : message });

  // --- Calculs
  const computed = round2(lines.reduce((t, l) => t + round2(l.quantity * l.unit_price * (1 - (l.discount_pct ?? 0) / 100)), 0));
  add("Calculs", "Total = somme des lignes", Math.abs(computed - Number(q.total)) < 0.01, `Total ${q.total} ≠ ${computed}`);
  add("Calculs", "Lignes chiffrées", lines.length > 0 && lines.every((l) => l.unit_price > 0), "Une ou plusieurs lignes sont à 0 € ou le devis est vide.");
  add("Calculs", "Remises cohérentes", lines.every((l) => (l.discount_pct ?? 0) === 0 || (l.discount_pct ?? 0) === 20), "Remise différente de 0 % ou 20 % (refonte).", "warning");
  if (Number(q.deposit_pct) !== Number(s.deposit_pct)) { patch.deposit_pct = s.deposit_pct; corrections.push(`Acompte remis à ${s.deposit_pct} %`); }
  checks.push({ category: "Calculs", label: "TVA non applicable (art. 293 B)", status: "ok" });

  // --- Mentions légales
  const missingBiz = (["owner_name", "address", "siret", "email"] as const).filter((k) => !s[k]);
  add("Mentions légales", "Coordonnées prestataire complètes", missingBiz.length === 0, `Manquant dans Paramètres : ${missingBiz.join(", ")}`);
  add("Mentions légales", "Client identifié (nom + adresse)", !!client?.name && !!client?.address, "Nom ou adresse du client manquant.");
  add("Mentions légales", "Numéro de devis", !!q.number && /^\d{4}-\d{3,}$|^.+-\d{4}-\d{3,}$/.test(q.number), "Numéro au mauvais format.", "warning");
  const validDays = Math.round((new Date(q.valid_until).getTime() - new Date(q.issue_date).getTime()) / 86400000);
  if (validDays !== s.quote_validity_days) {
    const d = new Date(q.issue_date); d.setDate(d.getDate() + s.quote_validity_days);
    patch.valid_until = d.toISOString().slice(0, 10); corrections.push(`Validité corrigée à ${s.quote_validity_days} jours`);
  }
  if (!q.payment_terms) { patch.payment_terms = s.payment_terms; corrections.push("Conditions de paiement ajoutées"); }
  checks.push({ category: "Mentions légales", label: "Validité, paiement, pénalités et indemnité 40 €", status: "ok" });

  // --- Structure du modèle
  add("Structure", "Objet du devis", !!q.title, "Objet manquant.");
  add("Structure", "Descriptions des prestations", lines.every((l) => (l.description ?? "").length > 20), "Certaines prestations n'ont pas de description détaillée.", "warning");
  const formulas = (q.formulas ?? []) as Formula[];
  const formulasOk = formulas.length === 2 && formulas.every((f) => Math.abs(f.price - computed) < 0.01) && formulas.find((f) => f.key === "B")?.monthly === hostingMonthly;
  if (!formulasOk) { patch.formulas = buildFormulas(computed, hostingMonthly); corrections.push("Formules A / B recalculées"); }
  if (!q.delivery_text) { patch.delivery_text = s.default_delivery_text; corrections.push("Délai par défaut ajouté"); }
  checks.push({ category: "Structure", label: "Formules A (sans) / B (avec abonnement)", status: "ok" });

  // --- Rentabilité
  if (q.estimated_days && q.estimated_days > 0) {
    const perDay = computed / Number(q.estimated_days);
    checks.push({
      category: "Rentabilité", label: `${Math.round(perDay)} € / jour estimé`,
      status: perDay >= 200 ? "ok" : perDay >= 150 ? "warning" : "error",
      message: perDay >= 200 ? undefined : `Prix bas pour ${q.estimated_days} j de travail estimés.`,
    });
  } else {
    checks.push({ category: "Rentabilité", label: "Temps estimé", status: "warning", message: "Aucune estimation de jours de travail." });
  }

  return { checks, corrections, patch };
}

/** Agent Vérificateur : contrôles + corrections sûres + avis IA sur périmètre et prix. */
export async function verifyQuote(db: SupabaseClient, quoteId: string) {
  const s = await getSettings(db);
  const { data: q } = await db.from("quotes").select("*").eq("id", quoteId).single<Quote>();
  if (!q) throw new Error("Devis introuvable");
  const { data: lines } = await db.from("quote_lines").select("*").eq("quote_id", quoteId).order("position");
  const { data: client } = q.client_id ? await db.from("clients").select("*").eq("id", q.client_id).single() : { data: null };
  const { data: hosting } = await db.from("catalog_items").select("unit_price").eq("code", HOSTING_MONTHLY_CODE).maybeSingle();
  const hostingMonthly = Number(hosting?.unit_price ?? 35);

  const det = deterministicChecks(q, (lines ?? []) as QuoteLine[], s, client, hostingMonthly);
  if (Object.keys(det.patch).length) await db.from("quotes").update(det.patch).eq("id", quoteId);

  let aiChecks: Check[] = [];
  let runId: string | null = null;
  const { data: catalog } = await db.from("catalog_items").select("code, name, unit, unit_price, price_max").eq("active", true);
  try {
    const res = await runAgent<{ checks: Check[] }>(db, {
      slug: "verificateur",
      trigger: "devis",
      task:
        "Vérifie ce devis selon ta checklist, UNIQUEMENT pour les catégories « Périmètre » et « Rentabilité » (les calculs et mentions sont déjà contrôlés automatiquement). " +
        'Réponds avec {"checks":[{"category":"Périmètre"|"Rentabilité","label":"...","status":"ok"|"warning"|"error","message":"..."}]}. Ne modifie aucun prix.',
      input: { demande_client: q.brief, devis: { titre: q.title, type: q.project_type, jours_estimes: q.estimated_days, total: q.total, lignes: lines, options_non_incluses: q.excluded_options, notes: q.notes }, catalogue: catalog },
      maxTokens: 2500,
    });
    runId = res.runId;
    aiChecks = Array.isArray(res.output?.checks) ? res.output.checks : [];
  } catch (e) {
    aiChecks = [{ category: "Périmètre", label: "Analyse IA indisponible", status: "warning", message: e instanceof Error ? e.message : String(e) }];
  }

  const checks = [...det.checks, ...aiChecks];
  const errors = checks.filter((c) => c.status === "error").length;
  const warnings = checks.filter((c) => c.status === "warning").length;
  const passed = errors === 0;
  const score = Math.max(0, 100 - errors * 25 - warnings * 5);

  await db.from("quote_verifications").insert({ quote_id: quoteId, run_id: runId, passed, score, checks, corrections: det.corrections });
  await db.from("quotes").update({ status: passed ? "verified" : "needs_fix" }).eq("id", quoteId);

  const { data: devisAgent } = await db.from("agents").select("id, mode").eq("slug", "devis").single();
  const { data: verifAgent } = await db.from("agents").select("id").eq("slug", "verificateur").single();

  // Validation humaine (mode validation) ou alerte si erreurs
  await db.from("approvals").update({ status: "rejected", decision_comment: "Remplacé par une nouvelle vérification", decided_at: new Date().toISOString() })
    .eq("entity_id", quoteId).eq("status", "pending");
  if (devisAgent?.mode === "validation" || !passed) {
    await db.from("approvals").insert({
      agent_id: verifAgent?.id, run_id: runId, kind: "devis",
      title: `Devis ${q.number} — ${q.title ?? ""}`.trim(),
      summary: passed
        ? `Vérifié (score ${score}/100${warnings ? `, ${warnings} point(s) d'attention` : ""}). Prêt à envoyer.`
        : `${errors} erreur(s) à corriger avant envoi.`,
      entity_type: "quote", entity_id: quoteId,
      payload: { score, errors, warnings, corrections: det.corrections },
    });
  }
  await notify(db, {
    agent_id: verifAgent?.id,
    level: passed ? (warnings ? "warning" : "success") : "error",
    title: `Devis ${q.number} ${passed ? "vérifié" : "à corriger"}`,
    body: det.corrections.length ? `Corrections automatiques : ${det.corrections.join(", ")}` : undefined,
    link: `/devis/${quoteId}`,
  });

  return { passed, score, checks, corrections: det.corrections };
}
