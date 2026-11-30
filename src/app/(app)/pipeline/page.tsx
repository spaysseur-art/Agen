import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { Kanban, type Card } from "@/components/kanban";

export default async function PipelinePage() {
  const db = await createClient();
  const [{ data: prospects }, { data: quotes }] = await Promise.all([
    db.from("prospects").select("id, company, city, status, score").not("status", "in", "(perdu,desinscrit,ecarte)").order("score", { ascending: false, nullsFirst: false }).limit(300),
    db.from("quotes").select("id, number, title, status, total, clients(name, company)").not("status", "in", "(refused,expired)").limit(100),
  ]);
  const cards: Card[] = [
    ...(prospects ?? []).map((p: any): Card => ({ id: p.id, title: p.company, sub: p.city, status: p.status, score: p.score, kind: "prospect", href: `/prospects/${p.id}` })),
    ...(quotes ?? []).map((q: any): Card => ({ id: q.id, title: q.clients?.company ?? q.clients?.name ?? q.number, sub: `${q.number} · ${q.title ?? ""}`, status: q.status, amount: Number(q.total), kind: "quote", href: `/devis/${q.id}` })),
  ];
  return (
    <>
      <PageHeader title="Pipeline commercial" subtitle="De la découverte du prospect à la signature. Glisse les prospects d'une colonne à l'autre." />
      <Kanban cards={cards} />
    </>
  );
}
