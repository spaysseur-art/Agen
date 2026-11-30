import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { loadQuote } from "@/lib/quote-data";
import { Badge, Card, CheckIcon, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { PdfViewer } from "@/components/pdf-viewer";
import { QuoteEditor } from "@/components/quote-editor";
import { CopyLink } from "@/components/copy-link";
import { reverifyQuote, setQuoteStatus } from "@/app/actions/devis";
import { decideApproval } from "@/app/actions/approvals";
import { QUOTE_STATUS } from "@/lib/types";
import { dateTimeFr } from "@/lib/format";
import type { Check } from "@/lib/agents/devis";

export const maxDuration = 120;

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const data = await loadQuote(db, { id });
  if (!data) notFound();
  const q = data.quote;
  const [{ data: verif }, { data: approval }] = await Promise.all([
    db.from("quote_verifications").select("*").eq("quote_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("approvals").select("id").eq("entity_id", id).eq("status", "pending").maybeSingle(),
  ]);
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const publicUrl = `${origin}/d/${q.public_token}`;
  const shareable = ["verified", "sent", "accepted"].includes(q.status);
  const checks = (verif?.checks ?? []) as Check[];
  const byCat = checks.reduce<Record<string, Check[]>>((m, c) => ((m[c.category] ??= []).push(c), m), {});

  const statusBtn = (status: string, label: string, cls = "btn-ghost") => (
    <form action={setQuoteStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><SubmitButton className={cls}>{label}</SubmitButton></form>
  );

  return (
    <>
      <PageHeader back={{ href: "/devis", label: "Devis" }}
        title={<span className="flex items-center gap-3">Devis {q.number}<Badge className={QUOTE_STATUS[q.status]?.cls}>{QUOTE_STATUS[q.status]?.label}</Badge></span>}
        subtitle={q.title}
        actions={<>
          <a href={`/apercu/${id}`} className="btn-ghost">Aperçu plein écran</a>
          <a href={`/api/devis/${id}/pdf?download=1`} className="btn-ghost">Télécharger</a>
          {shareable && <CopyLink url={publicUrl} />}
          {shareable && <a href={publicUrl} target="_blank" className="btn-ghost">Voir côté client</a>}
          {q.status === "verified" && statusBtn("sent", "Marquer envoyé", "btn-brand")}
          {q.status === "sent" && statusBtn("accepted", "Marquer signé")}
          {["sent", "verified"].includes(q.status) && statusBtn("refused", "Refusé")}
        </>} />

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <PdfViewer src={`/api/devis/${id}/pdf?v=${encodeURIComponent(String((q as any).updated_at ?? ""))}`} title={`Devis ${q.number}`} />
          {q.status !== "accepted" && (
            <details className="card p-4" open={q.status === "needs_fix"}>
              <summary className="cursor-pointer text-sm font-semibold text-ink">Modifier le devis</summary>
              <div className="mt-4">
                <QuoteEditor id={id} title={q.title ?? ""} delivery={q.delivery_text ?? ""} notes={q.notes ?? ""} days={q.estimated_days}
                  excluded={q.excluded_options ?? []}
                  lines={data.lines.map((l) => ({ label: l.label, description: l.description ?? "", quantity: Number(l.quantity), unit: l.unit, unit_price: Number(l.unit_price), discount_pct: Number(l.discount_pct) }))} />
              </div>
            </details>
          )}
        </div>

        <div className="space-y-6">
          {approval && (
            <Card title="Ta validation">
              <p className="mb-3 text-sm text-zinc-600">{verif?.passed ? "Le Vérificateur a validé ce devis. Valide-le pour le marquer prêt à envoyer." : "Des erreurs restent à corriger. Tu peux quand même forcer la validation."}</p>
              <form className="space-y-2">
                <input type="hidden" name="id" value={approval.id} />
                <input name="comment" className="input" placeholder="Commentaire (facultatif)" />
                <div className="flex gap-2">
                  <SubmitButton formAction={decideApproval} name="decision" value="approved" className="btn-brand">Valider</SubmitButton>
                  <SubmitButton formAction={decideApproval} name="decision" value="rejected" className="btn-ghost">Refuser</SubmitButton>
                </div>
              </form>
            </Card>
          )}

          <Card title={verif ? `Vérification · ${verif.score}/100` : "Vérification"}
            actions={q.status !== "accepted" && <form action={reverifyQuote}><input type="hidden" name="id" value={id} /><SubmitButton className="btn-ghost px-2 py-1 text-xs" pending="…">Relancer</SubmitButton></form>}>
            {verif ? (
              <div className="space-y-4">
                <p className="text-[11px] text-zinc-400">{dateTimeFr(verif.created_at)}</p>
                {(verif.corrections ?? []).length > 0 && (
                  <div className="rounded-md bg-brand-50 p-3 text-xs text-brand">
                    <p className="mb-1 font-semibold">Corrigé automatiquement</p>
                    <ul className="list-disc pl-4">{verif.corrections.map((c: string) => <li key={c}>{c}</li>)}</ul>
                  </div>
                )}
                {Object.entries(byCat).map(([cat, items]) => (
                  <div key={cat}>
                    <p className="mb-1 text-xs font-semibold text-zinc-500">{cat}</p>
                    <ul className="space-y-1">
                      {items.map((c, i) => (
                        <li key={i} className="flex gap-1.5 text-xs">
                          <CheckIcon status={c.status} />
                          <span><span className="text-zinc-800">{c.label}</span>{c.message && <span className="block text-zinc-500">{c.message}</span>}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-zinc-400">Pas encore vérifié.</p>}
          </Card>

          {q.brief && (
            <Card title="Demande d'origine">
              <p className="whitespace-pre-wrap text-xs text-zinc-600">{q.brief}</p>
            </Card>
          )}
          {q.notes && (
            <Card title="Notes internes / questions">
              <p className="whitespace-pre-wrap text-xs text-zinc-600">{q.notes}</p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
