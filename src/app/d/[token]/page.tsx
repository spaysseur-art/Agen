import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { loadQuote } from "@/lib/quote-data";
import { PdfViewer } from "@/components/pdf-viewer";
import { SignForm } from "@/components/sign-form";
import { eur } from "@/lib/format";
import type { Formula } from "@/lib/types";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PublicQuote({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const data = await loadQuote(await createClient(), { token });
  if (!data || ["draft", "to_verify", "needs_fix"].includes(data.quote.status)) notFound();
  const q = data.quote;
  const expired = new Date(q.valid_until) < new Date(new Date().toDateString());
  const monthly = ((q.formulas ?? []) as Formula[]).find((f) => f.key === "B")?.monthly ?? 35;

  return (
    <main className="min-h-screen bg-zinc-100 px-4 py-10">
      <div className="mx-auto mb-4 flex max-w-[820px] justify-end">
        <a href={`/api/public/devis/${token}/pdf?download=1`} className="btn-ghost">Télécharger le PDF</a>
      </div>
      <div className="mx-auto max-w-[820px]"><PdfViewer src={`/api/public/devis/${token}/pdf?v=${encodeURIComponent(String((q as any).updated_at ?? ""))}`} title={`Devis ${q.number}`} /></div>
      <div className="mx-auto mt-6 max-w-[820px] card p-6">
        <h2 className="mb-4 font-semibold text-ink">Accepter ce devis</h2>
        {q.status === "accepted" ? <p className="text-sm text-emerald-700">Ce devis a été signé par {q.signed_by}. Merci !</p>
          : expired ? <p className="text-sm text-zinc-600">Ce devis a expiré. Contactez {data.settings.trade_name} ({data.settings.email}) pour une nouvelle proposition.</p>
          : q.status === "refused" ? <p className="text-sm text-zinc-600">Ce devis n&apos;est plus disponible.</p>
          : <SignForm token={token} total={eur(q.total)} monthly={eur(monthly)} />}
      </div>
    </main>
  );
}
