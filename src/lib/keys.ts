import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type KeyName = "ANTHROPIC_API_KEY" | "BREVO_API_KEY";

/** Clé API : variable d'environnement en priorité, sinon la clé saisie dans Paramètres > Clés API. */
export async function getApiKey(db: SupabaseClient, name: KeyName): Promise<string | null> {
  if (process.env[name]) return process.env[name]!;
  const { data } = await db.from("api_keys").select("value").eq("name", name).maybeSingle();
  return data?.value ?? null;
}
