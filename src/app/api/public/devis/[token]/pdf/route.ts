import { createClient } from "@/lib/supabase/server";
import { loadQuote } from "@/lib/quote-data";
import { renderQuotePdf } from "@/lib/quote-pdf";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response("Introuvable", { status: 404 });
  const data = await loadQuote(await createClient(), { token });
  if (!data || ["draft", "to_verify", "needs_fix"].includes(data.quote.status)) return new Response("Introuvable", { status: 404 });
  const pdf = await renderQuotePdf(data);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${new URL(req.url).searchParams.has("download") ? "attachment" : "inline"}; filename="Devis-${data.quote.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
