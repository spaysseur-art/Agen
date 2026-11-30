export type Agent = {
  id: string; slug: string; name: string; description: string | null; icon: string | null;
  status: "active" | "paused" | "error" | "disabled"; mode: "validation" | "autonome";
  model: string; system_prompt: string | null; config: Record<string, unknown>;
  schedule: string | null; monthly_budget_eur: number | null; last_run_at: string | null;
};

export type Skill = {
  id: string; slug: string; name: string; description: string | null; category: string | null;
  current_version: number; is_global: boolean; updated_at: string;
};

export type SkillVersion = {
  id: string; skill_id: string; version: number; content: string; examples: unknown[];
  allowed_tools: string[]; change_note: string | null; created_at: string;
};

export type QuoteLine = {
  id?: string; quote_id?: string; position: number; catalog_item_id?: string | null;
  label: string; description: string | null; quantity: number; unit: string;
  unit_price: number; discount_pct: number; line_total?: number;
};

export type Formula = { key: "A" | "B"; title: string; price: number; monthly?: number; text: string };
export type ExcludedOption = { label: string; price: number };

export type Quote = {
  id: string; number: string; client_id: string | null; status: string; title: string | null;
  brief: string | null; project_type: string | null; issue_date: string; valid_until: string;
  deposit_pct: number; payment_terms: string | null; subtotal: number; discount_total: number;
  total: number; estimated_days: number | null; notes: string | null; delivery_text: string | null;
  excluded_options: ExcludedOption[]; formulas: Formula[]; signed_at: string | null;
  signed_by: string | null; public_token: string; created_at: string;
};

export type Client = {
  id: string; name: string; company: string | null; email: string | null; phone: string | null;
  address: string | null; siret: string | null; website: string | null; notes: string | null;
};

export type BusinessSettings = {
  trade_name: string | null; owner_name: string | null; address: string | null; siret: string | null;
  email: string | null; phone: string | null; website: string | null; iban: string | null;
  legal_status: string; vat_mention: string; deposit_pct: number; quote_validity_days: number;
  payment_terms: string; late_penalty_text: string; quote_prefix: string; tagline: string | null;
  brand_initials: string | null; brand_color: string | null; brand_dark: string | null;
  default_delivery_text: string | null; default_notes: string | null;
};

export const QUOTE_STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Brouillon", cls: "bg-zinc-100 text-zinc-700" },
  to_verify: { label: "En vérification", cls: "bg-blue-50 text-blue-700" },
  needs_fix: { label: "À corriger", cls: "bg-amber-50 text-amber-800" },
  verified: { label: "Vérifié", cls: "bg-emerald-50 text-emerald-700" },
  sent: { label: "Envoyé", cls: "bg-indigo-50 text-indigo-700" },
  accepted: { label: "Signé", cls: "bg-emerald-600 text-white" },
  refused: { label: "Refusé", cls: "bg-red-50 text-red-700" },
  expired: { label: "Expiré", cls: "bg-zinc-100 text-zinc-500" },
};

export const AGENT_STATUS: Record<string, { label: string; dot: string }> = {
  active: { label: "Actif", dot: "bg-emerald-500" },
  paused: { label: "En pause", dot: "bg-amber-400" },
  error: { label: "En erreur", dot: "bg-red-500" },
  disabled: { label: "Désactivé", dot: "bg-zinc-300" },
};

export const MODELS = [
  { id: "claude-haiku-5-5", label: "Haiku 5.5 — rapide, économique" },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5 — équilibré" },
  { id: "claude-opus-5-5", label: "Opus 5.5 — le plus capable (cher)" },
];

export const PROSPECT_STATUS: Record<string, { label: string; cls: string; col: string }> = {
  nouveau: { label: "Nouveau", cls: "bg-zinc-100 text-zinc-700", col: "Trouvés" },
  qualifie: { label: "Qualifié", cls: "bg-sky-50 text-sky-700", col: "Trouvés" },
  a_contacter: { label: "Email prêt", cls: "bg-violet-50 text-violet-700", col: "Trouvés" },
  contacte: { label: "Contacté", cls: "bg-indigo-50 text-indigo-700", col: "Contactés" },
  relance: { label: "Relancé", cls: "bg-indigo-50 text-indigo-700", col: "Contactés" },
  repondu: { label: "A répondu", cls: "bg-amber-50 text-amber-800", col: "En discussion" },
  rdv: { label: "RDV", cls: "bg-amber-100 text-amber-900", col: "En discussion" },
  devis: { label: "Devis", cls: "bg-emerald-50 text-emerald-700", col: "Devis" },
  gagne: { label: "Gagné", cls: "bg-emerald-600 text-white", col: "Signés" },
  perdu: { label: "Perdu", cls: "bg-zinc-100 text-zinc-500", col: "Perdus" },
  desinscrit: { label: "Désinscrit", cls: "bg-red-50 text-red-700", col: "Perdus" },
  ecarte: { label: "Écarté", cls: "bg-zinc-100 text-zinc-400", col: "Perdus" },
};

export const AGENT_COLORS: Record<string, string> = {
  devis: "#1f7a5c", verificateur: "#0f766e", superviseur: "#475569", prospection: "#7c3aed", inbox: "#2563eb",
  facturation: "#b45309", projets: "#0891b2", onboarding: "#db2777", maintenance: "#65a30d", monitoring: "#dc2626",
  contenu: "#9333ea", compta: "#ca8a04",
};
