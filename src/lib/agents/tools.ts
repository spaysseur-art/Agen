import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { searchSirene, searchOsm } from "@/lib/prospection/sources";
import { auditWebsite } from "@/lib/prospection/audit";
import { saveCandidates, event } from "@/lib/prospection/pipeline";

export type ToolContext = { db: SupabaseClient; agentId: string; runId: string; origin?: string };
export type AgentTool = {
  name: string; label: string; category: string; description: string;
  risk: "lecture" | "ecriture" | "envoi";
  input_schema: Record<string, unknown>;
  run: (ctx: ToolContext, input: any) => Promise<unknown>;
};

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required });

export const TOOLS: Record<string, AgentTool> = {
  search_companies: {
    name: "search_companies", label: "Chercher dans l'annuaire officiel", category: "Prospection", risk: "lecture",
    description: "Cherche des entreprises actives dans l'annuaire officiel français (SIRENE) par mot-clé et département. Renvoie nom, SIRET, activité, adresse, dirigeant.",
    input_schema: obj({ query: { type: "string", description: "Mot-clé (ex. boulangerie, plombier)" }, department: { type: "string", description: "Code département (22, 29, 35, 56…)" }, page: { type: "number" } }, ["department"]),
    run: async (_c, i) => (await searchSirene({ query: i.query, department: String(i.department), page: i.page ?? 1, perPage: 15 })).candidates,
  },
  search_osm: {
    name: "search_osm", label: "Chercher sur OpenStreetMap", category: "Prospection", risk: "lecture",
    description: "Cherche des commerces/artisans sur OpenStreetMap dans un département breton, avec site, email, téléphone quand ils sont renseignés.",
    input_schema: obj({ sector: { type: "string", description: "Secteur (restaurant, boulangerie, coiffeur, hotel, plombier…)" }, department: { type: "string" } }, ["sector", "department"]),
    run: async (_c, i) => (await searchOsm({ sector: i.sector, department: String(i.department), limit: 40, onlyWithContact: true })).candidates.slice(0, 25),
  },
  audit_website: {
    name: "audit_website", label: "Auditer un site web", category: "Prospection", risk: "lecture",
    description: "Analyse un site web : HTTPS, adapté mobile, vitesse, description Google, technologie, année de mise à jour, emails et téléphones trouvés.",
    input_schema: obj({ url: { type: "string" } }, ["url"]),
    run: async (_c, i) => auditWebsite(i.url),
  },
  fetch_page: {
    name: "fetch_page", label: "Lire une page web", category: "Web", risk: "lecture",
    description: "Récupère le texte d'une page web publique (8 000 caractères max).",
    input_schema: obj({ url: { type: "string" } }, ["url"]),
    run: async (_c, i) => {
      const res = await fetch(i.url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ArthurPicaudAgents/1.0)" }, cache: "no-store" });
      const html = await res.text();
      return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 8000);
    },
  },
  list_prospects: {
    name: "list_prospects", label: "Consulter la base prospects", category: "Base clients", risk: "lecture",
    description: "Liste les prospects de la base, filtrables par statut et ville.",
    input_schema: obj({ status: { type: "string" }, city: { type: "string" }, limit: { type: "number" } }),
    run: async (c, i) => {
      let q = c.db.from("prospects").select("id, company, city, status, score, email, phone, website, score_reason").order("updated_at", { ascending: false }).limit(Math.min(i.limit ?? 20, 50));
      if (i.status) q = q.eq("status", i.status);
      if (i.city) q = q.ilike("city", `%${i.city}%`);
      return (await q).data;
    },
  },
  save_prospect: {
    name: "save_prospect", label: "Ajouter un prospect à la base", category: "Base clients", risk: "ecriture",
    description: "Ajoute une entreprise à la base prospects (ignorée si déjà présente).",
    input_schema: obj({
      company: { type: "string" }, siret: { type: "string" }, activity: { type: "string" }, email: { type: "string" }, phone: { type: "string" },
      website: { type: "string" }, address: { type: "string" }, city: { type: "string" }, department: { type: "string" }, contact_name: { type: "string" }, notes: { type: "string" },
    }, ["company"]),
    run: async (c, i) => {
      const added = await saveCandidates(c.db, null, [{ ...i, source: "sirene", source_ref: i.siret ?? `agent-${i.company}-${i.city ?? ""}` }]);
      return added ? "Prospect ajouté" : "Déjà présent ou ignoré";
    },
  },
  update_prospect: {
    name: "update_prospect", label: "Mettre à jour un prospect", category: "Base clients", risk: "ecriture",
    description: "Change le statut, le score ou ajoute une note à un prospect existant.",
    input_schema: obj({ id: { type: "string" }, status: { type: "string" }, score: { type: "number" }, note: { type: "string" } }, ["id"]),
    run: async (c, i) => {
      const patch: Record<string, unknown> = {};
      if (i.status) patch.status = i.status;
      if (typeof i.score === "number") patch.score = i.score;
      if (Object.keys(patch).length) await c.db.from("prospects").update(patch).eq("id", i.id);
      if (i.note) await event(c.db, i.id, "note", i.note);
      return "OK";
    },
  },
  draft_email: {
    name: "draft_email", label: "Préparer un email (à valider)", category: "Emails", risk: "envoi",
    description: "Prépare un email pour un prospect. Il n'est PAS envoyé : il part en validation (ou est approuvé si l'agent est autonome).",
    input_schema: obj({ prospect_id: { type: "string" }, subject: { type: "string" }, body: { type: "string" }, step: { type: "number" } }, ["prospect_id", "subject", "body"]),
    run: async (c, i) => {
      const { data: a } = await c.db.from("agents").select("mode").eq("id", c.agentId).single();
      await c.db.from("prospect_emails").insert({ prospect_id: i.prospect_id, step: i.step ?? 0, subject: i.subject, body: i.body, status: a?.mode === "autonome" ? "approuve" : "brouillon" });
      await event(c.db, i.prospect_id, "email", "Email préparé par un agent");
      return a?.mode === "autonome" ? "Email approuvé, il partira au prochain envoi" : "Email en attente de validation";
    },
  },
};

export const TOOL_LIST = Object.values(TOOLS).map(({ run, input_schema, ...t }) => t);
