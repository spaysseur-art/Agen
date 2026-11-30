import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, Empty, PageHeader } from "@/components/ui";
import { BarChart, Sparkline, Funnel } from "@/components/charts";
import { AgentLiveCard } from "@/components/agent-card";
import { type Agent } from "@/lib/types";
import { dateTimeFr, eur } from "@/lib/format";

const MONTHS = ["janv", "févr", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"];

export default async function Dashboard() {
  const db = await createClient();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const sixMonths = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const twoWeeks = new Date(Date.now() - 13 * 86400000); twoWeeks.setHours(0, 0, 0, 0);
  const since15 = new Date(Date.now() - 15 * 60000).toISOString();

  const [{ data: agents }, { data: runs }, { data: approvals }, { data: quotes }, { data: prospects }, { data: logs }, { data: emails }] = await Promise.all([
    db.from("agents").select("*").order("name"),
    db.from("agent_runs").select("agent_id, status, cost_eur, started_at").gte("started_at", twoWeeks < monthStart ? twoWeeks.toISOString() : monthStart.toISOString()),
    db.from("approvals").select("*").eq("status", "pending").order("created_at", { ascending: false }).limit(5),
    db.from("quotes").select("id, number, title, status, total, signed_at, created_at, clients(name, company)").gte("created_at", sixMonths.toISOString()).order("created_at", { ascending: false }),
    db.from("prospects").select("status"),
    db.from("agent_logs").select("agent_id, message, level, created_at").order("created_at", { ascending: false }).limit(200),
    db.from("prospect_emails").select("status, sent_at").eq("status", "envoye").gte("sent_at", twoWeeks.toISOString()),
  ]);

  // Stats agents
  const stats = new Map<string, { runs: number; errors: number; cost: number }>();
  for (const r of (runs ?? []).filter((r: any) => new Date(r.started_at) >= monthStart)) {
    const s = stats.get(r.agent_id) ?? { runs: 0, errors: 0, cost: 0 }; s.runs++; if (r.status === "error") s.errors++; s.cost += Number(r.cost_eur ?? 0); stats.set(r.agent_id, s);
  }
  const busy = new Set((runs ?? []).filter((r: any) => r.status === "running" || r.started_at >= since15).map((r: any) => r.agent_id));
  const lastLog = new Map<string, string>();
  for (const l of logs ?? []) if (l.agent_id && !lastLog.has(l.agent_id)) lastLog.set(l.agent_id, l.message);
  const costMonth = [...stats.values()].reduce((t, s) => t + s.cost, 0);

  // Séries 14 jours
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(twoWeeks); d.setDate(d.getDate() + i); return d; });
  const dayKey = (d: Date | string) => new Date(d).toISOString().slice(0, 10);
  const costByDay = days.map((d) => (runs ?? []).filter((r: any) => dayKey(r.started_at) === dayKey(d)).reduce((t: number, r: any) => t + Number(r.cost_eur ?? 0), 0));
  const runsByDay = days.map((d) => (runs ?? []).filter((r: any) => dayKey(r.started_at) === dayKey(d)).length);
  const mailsByDay = days.map((d) => (emails ?? []).filter((e: any) => dayKey(e.sent_at) === dayKey(d)).length);

  // CA signé par mois (6 mois)
  const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const signed = (quotes ?? []).filter((q: any) => q.status === "accepted");
  const caByMonth = months.map((m) => ({ label: MONTHS[m.getMonth()], value: signed.filter((q: any) => { const d = new Date(q.signed_at ?? q.created_at); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).reduce((t: number, q: any) => t + Number(q.total), 0) }));
  const caMonth = caByMonth[5].value;
  const pipeline = (quotes ?? []).filter((q: any) => ["verified", "sent"].includes(q.status)).reduce((t: number, q: any) => t + Number(q.total), 0);
  const pc = (...s: string[]) => (prospects ?? []).filter((p: any) => s.includes(p.status)).length;
  const active = (agents ?? []).filter((a: Agent) => a.status === "active");

  return (
    <>
      <PageHeader title={`Bonjour Arthur 👋`} subtitle={`${active.length} agent(s) actif(s) · ${approvals?.length ?? 0} action(s) à valider`}
        actions={<><Link href="/agents/carte" className="btn-ghost">Carte des agents</Link><Link href="/devis/nouveau" className="btn-brand">+ Nouveau devis</Link></>} />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card p-4"><p className="text-xs text-zinc-500">CA signé ce mois</p><p className="mt-1 text-2xl font-semibold text-ink">{eur(caMonth)}</p><p className="mt-1 text-[11px] text-zinc-400">Devis en cours : {eur(pipeline)}</p></div>
        <div className="card p-4"><p className="text-xs text-zinc-500">Prospects</p><p className="mt-1 text-2xl font-semibold text-ink">{prospects?.length ?? 0}</p><Sparkline values={mailsByDay} color="#7c3aed" height={22} /><p className="text-[11px] text-zinc-400">{mailsByDay.reduce((a, b) => a + b, 0)} emails envoyés (14 j)</p></div>
        <div className="card p-4"><p className="text-xs text-zinc-500">Activité des agents</p><p className="mt-1 text-2xl font-semibold text-ink">{runsByDay.reduce((a, b) => a + b, 0)}</p><Sparkline values={runsByDay} height={22} /><p className="text-[11px] text-zinc-400">exécutions sur 14 jours</p></div>
        <div className="card p-4"><p className="text-xs text-zinc-500">Coût IA du mois</p><p className="mt-1 text-2xl font-semibold text-ink">{eur(costMonth, 2)}</p><Sparkline values={costByDay} color="#b45309" height={22} /><p className="text-[11px] text-zinc-400">estimation</p></div>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card title="CA signé — 6 derniers mois" className="lg:col-span-2"><BarChart data={caByMonth} format={(v) => eur(v)} /></Card>
        <Card title="Entonnoir de prospection" actions={<Link href="/prospects" className="text-xs text-zinc-500 hover:text-ink">Ouvrir →</Link>}>
          <Funnel steps={[
            { label: "Trouvés", value: prospects?.length ?? 0, color: "#a1a1aa" },
            { label: "Contactés", value: pc("contacte", "relance", "repondu", "rdv", "devis", "gagne"), color: "#6366f1" },
            { label: "Réponses", value: pc("repondu", "rdv", "devis", "gagne"), color: "#f59e0b" },
            { label: "Signés", value: pc("gagne"), color: "#1f7a5c" },
          ]} />
        </Card>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">Agents en direct</h2>
        <div className="flex gap-3 text-xs"><Link href="/agents/nouveau" className="text-brand hover:underline">+ Créer un agent</Link><Link href="/agents" className="text-zinc-500 hover:text-ink">Tous les agents →</Link></div>
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {[...(agents ?? [])].sort((a: Agent, b: Agent) => (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1)).map((a: Agent) => (
          <AgentLiveCard key={a.id} a={a} busy={busy.has(a.id)} lastLog={lastLog.get(a.id)} runs={stats.get(a.id)?.runs ?? 0} errors={stats.get(a.id)?.errors ?? 0} />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="À valider" actions={<Link href="/validations" className="text-xs text-zinc-500 hover:text-ink">Tout voir →</Link>}>
          {approvals?.length ? (
            <ul className="space-y-2">
              {approvals.map((a: any) => (
                <li key={a.id}><Link href={a.entity_type === "quote" ? `/devis/${a.entity_id}` : a.kind === "emails_prospection" ? "/prospects?vue=emails" : "/validations"} className="block rounded-lg border border-zinc-100 p-3 hover:border-zinc-300">
                  <p className="text-sm font-medium text-ink">{a.title}</p><p className="text-xs text-zinc-500">{a.summary}</p></Link></li>
              ))}
            </ul>
          ) : <Empty>Rien à valider 🎉</Empty>}
        </Card>
        <Card title="Derniers devis" actions={<Link href="/devis" className="text-xs text-zinc-500 hover:text-ink">Tout voir →</Link>}>
          {quotes?.length ? (
            <ul className="divide-y divide-zinc-100 text-sm">
              {quotes.slice(0, 5).map((q: any) => (
                <li key={q.id} className="flex items-center gap-3 py-2"><Link href={`/devis/${q.id}`} className="font-mono text-xs text-zinc-500">{q.number}</Link><span className="flex-1 truncate">{q.clients?.company ?? q.clients?.name ?? "—"}</span><span className="font-medium">{eur(q.total)}</span><span className="w-20 text-right text-[11px] text-zinc-400">{dateTimeFr(q.created_at)}</span></li>
              ))}
            </ul>
          ) : <Empty>Aucun devis</Empty>}
        </Card>
      </div>
    </>
  );
}
