import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, Empty, PageHeader, Badge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { decideApproval, markAllRead } from "@/app/actions/approvals";
import { dateTimeFr } from "@/lib/format";

const LEVEL: Record<string, string> = { info: "bg-zinc-100 text-zinc-600", success: "bg-emerald-50 text-emerald-700", warning: "bg-amber-50 text-amber-800", error: "bg-red-50 text-red-700" };

export default async function ValidationsPage() {
  const db = await createClient();
  const [{ data: pending }, { data: done }, { data: notifs }] = await Promise.all([
    db.from("approvals").select("*, agents(name)").eq("status", "pending").order("created_at", { ascending: false }),
    db.from("approvals").select("*, agents(name)").neq("status", "pending").order("decided_at", { ascending: false }).limit(10),
    db.from("notifications").select("*").order("created_at", { ascending: false }).limit(40),
  ]);

  return (
    <>
      <PageHeader title="À valider" subtitle="Les actions que tes agents attendent de toi avant d'agir." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {pending?.length ? pending.map((a: any) => (
            <div key={a.id} className="card p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-zinc-500">{a.agents?.name} · {dateTimeFr(a.created_at)}</p>
                  <p className="mt-0.5 font-medium text-ink">{a.title}</p>
                  <p className="mt-1 text-sm text-zinc-600">{a.summary}</p>
                  {a.payload?.corrections?.length > 0 && (
                    <p className="mt-1 text-xs text-zinc-500">Corrigé automatiquement : {a.payload.corrections.join(", ")}</p>
                  )}
                </div>
                {a.entity_type === "quote" && <Link href={`/devis/${a.entity_id}`} className="btn-ghost shrink-0">Ouvrir le devis</Link>}
              </div>
              <form className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
                <input type="hidden" name="id" value={a.id} />
                <input name="comment" className="input max-w-sm flex-1" placeholder="Commentaire (facultatif)" />
                <SubmitButton formAction={decideApproval} name="decision" value="approved" className="btn-brand">Valider</SubmitButton>
                <SubmitButton formAction={decideApproval} name="decision" value="rejected" className="btn-ghost">Refuser</SubmitButton>
              </form>
            </div>
          )) : <div className="card"><Empty>Rien à valider pour le moment.</Empty></div>}

          {!!done?.length && (
            <Card title="Décisions récentes">
              <ul className="divide-y divide-zinc-100 text-sm">
                {done.map((a: any) => (
                  <li key={a.id} className="flex items-center gap-3 py-2">
                    <Badge className={a.status === "approved" ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600"}>{a.status === "approved" ? "Validé" : "Refusé"}</Badge>
                    <span className="flex-1 truncate">{a.title}</span>
                    <span className="text-xs text-zinc-400">{dateTimeFr(a.decided_at)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Card title={<span id="notifications">Notifications</span>} actions={<form action={markAllRead}><button className="text-xs text-zinc-500 hover:text-ink">Tout marquer lu</button></form>}>
          {notifs?.length ? (
            <ul className="space-y-3">
              {notifs.map((n: any) => (
                <li key={n.id} className={n.read ? "opacity-60" : ""}>
                  <div className="flex items-center gap-2"><Badge className={LEVEL[n.level]}>{n.level}</Badge><span className="text-[11px] text-zinc-400">{dateTimeFr(n.created_at)}</span></div>
                  {n.link ? <Link href={n.link} className="mt-0.5 block text-sm font-medium text-ink hover:underline">{n.title}</Link> : <p className="mt-0.5 text-sm font-medium text-ink">{n.title}</p>}
                  {n.body && <p className="text-xs text-zinc-500">{n.body}</p>}
                </li>
              ))}
            </ul>
          ) : <Empty>Aucune notification</Empty>}
        </Card>
      </div>
    </>
  );
}
