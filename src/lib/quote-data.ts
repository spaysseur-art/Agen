import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BusinessSettings, Client, Quote, QuoteLine } from "./types";

export type QuoteBundle = { quote: Quote & { chosen_formula?: string | null }; lines: QuoteLine[]; client: Client | null; settings: BusinessSettings };

export async function loadQuote(db: SupabaseClient, by: { id?: string; token?: string }): Promise<QuoteBundle | null> {
  if (by.token) {
    const { data } = await db.rpc("get_public_quote", { p_token: by.token });
    if (!data) return null;
    return normalize(data.quote, data.lines ?? [], data.client ?? null, data.settings);
  }
  const { data: quote } = await db.from("quotes").select("*").eq("id", by.id!).maybeSingle();
  if (!quote) return null;
  const [{ data: lines }, { data: client }, { data: settings }] = await Promise.all([
    db.from("quote_lines").select("*").eq("quote_id", quote.id).order("position"),
    quote.client_id ? db.from("clients").select("*").eq("id", quote.client_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("business_settings").select("*").eq("id", 1).single(),
  ]);
  return normalize(quote, lines ?? [], client, settings);
}

function normalize(quote: any, lines: any[], client: any, settings: any): QuoteBundle {
  const num = (v: unknown) => (v == null ? v : Number(v));
  for (const k of ["subtotal", "discount_total", "total", "deposit_pct", "estimated_days"]) quote[k] = num(quote[k]);
  const normLines = lines.map((l: any) => ({ ...l, quantity: Number(l.quantity), unit_price: Number(l.unit_price), discount_pct: Number(l.discount_pct), line_total: Number(l.line_total) }));
  return { quote, lines: normLines as QuoteLine[], client: client as Client | null, settings: settings as BusinessSettings };
}
