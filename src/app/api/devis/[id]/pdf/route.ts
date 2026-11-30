import { createClient } from "@/lib/supabase/server";
import { loadQuote } from "@/lib/quote-data";
import { renderQuotePdf } from "@/lib/quote-pdf";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadQuote(await createClient(), { id });
  if (!data) return new Response("Introuvable", { status: 404 });
  const pdf = await renderQuotePdf(data);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${new URL(req.url).searchParams.has("download") ? "attachment" : "inline"}; filename="Devis-${data.quote.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
