import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { QUOTE_STATUS } from "@/lib/types";
import { dateFr, eur } from "@/lib/format";

export default async function DevisList({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { statut } = await searchParams;
  const db = await createClient();
  let query = db.from("quotes").select("id, number, title, status, total, issue_date, valid_until, clients(name, company)").order("created_at", { ascending: false });
  if (statut) query = query.eq("status", statut);
  const { data: quotes } = await query;

  return (
    <>
      <PageHeader title="Devis" subtitle="Rédigés par l'agent Devis, contrôlés par le Vérificateur, validés par toi."
        actions={<Link href="/devis/nouveau" className="btn-brand">+ Nouveau devis</Link>} />
      <div className="mb-4 flex flex-wrap gap-1.5 text-xs">
        <Link href="/devis" className={`rounded-full px-3 py-1 ${!statut ? "bg-ink text-white" : "bg-white ring-1 ring-zinc-200"}`}>Tous</Link>
        {Object.entries(QUOTE_STATUS).map(([k, v]) => (
          <Link key={k} href={`/devis?statut=${k}`} className={`rounded-full px-3 py-1 ${statut === k ? "bg-ink text-white" : "bg-white ring-1 ring-zinc-200"}`}>{v.label}</Link>
        ))}
      </div>
      <div className="card overflow-hidden">
        {quotes?.length ? (
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
              <tr><th className="px-4 py-2 font-medium">N°</th><th className="px-4 py-2 font-medium">Client / objet</th><th className="px-4 py-2 font-medium">Statut</th><th className="px-4 py-2 font-medium">Date</th><th className="px-4 py-2 text-right font-medium">Total HT</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {quotes.map((q: any) => (
                <tr key={q.id} className="hover:bg-zinc-50/60">
                  <td className="px-4 py-3 font-mono text-xs"><Link href={`/devis/${q.id}`}>{q.number}</Link></td>
                  <td className="px-4 py-3"><Link href={`/devis/${q.id}`} className="font-medium text-ink hover:underline">{q.clients?.company ?? q.clients?.name ?? "—"}</Link><p className="max-w-md truncate text-xs text-zinc-500">{q.title}</p></td>
                  <td className="px-4 py-3"><Badge className={QUOTE_STATUS[q.status]?.cls}>{QUOTE_STATUS[q.status]?.label}</Badge></td>
                  <td className="px-4 py-3 text-xs text-zinc-500">{dateFr(q.issue_date, { day: "2-digit", month: "short", year: "numeric" })}</td>
                  <td className="px-4 py-3 text-right font-medium">{eur(q.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty>Aucun devis</Empty>}
      </div>
    </>
  );
}
