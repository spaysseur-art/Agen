import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge, Dot, PageHeader } from "@/components/ui";
import { AGENT_STATUS, AGENT_COLORS, type Agent } from "@/lib/types";
import { AgentIcon } from "@/components/agent-icon";
import { dateTimeFr, eur } from "@/lib/format";

export default async function AgentsPage() {
  const db = await createClient();
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const [{ data: agents }, { data: runs }, { data: links }] = await Promise.all([
    db.from("agents").select("*").order("name"),
    db.from("agent_runs").select("agent_id, status, cost_eur").gte("started_at", monthStart.toISOString()),
    db.from("agent_skills").select("agent_id").eq("enabled", true),
  ]);
  const stats = new Map<string, { runs: number; errors: number; cost: number }>();
  for (const r of runs ?? []) {
    const s = stats.get(r.agent_id) ?? { runs: 0, errors: 0, cost: 0 };
    s.runs++; if (r.status === "error") s.errors++; s.cost += Number(r.cost_eur ?? 0); stats.set(r.agent_id, s);
  }
  const skillCount = (id: string) => (links ?? []).filter((l: any) => l.agent_id === id).length;

  return (
    <>
      <PageHeader title="Agents" subtitle="Active, mets en pause, passe en autonome et surveille chaque agent." actions={<><Link href="/agents/carte" className="btn-ghost">Carte des agents</Link><Link href="/agents/nouveau" className="btn-brand">+ Créer un agent</Link></>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(agents ?? []).map((a: Agent) => {
          const s = stats.get(a.id); const st = AGENT_STATUS[a.status];
          return (
            <Link key={a.id} href={`/agents/${a.slug}`} className="card block p-4 transition hover:border-zinc-300 hover:shadow-sm">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 font-medium text-ink"><AgentIcon icon={a.icon} color={a.status === "active" ? (AGENT_COLORS[a.slug] ?? (a.config as any)?.color ?? "#71717a") : "#a1a1aa"} size={13} />{a.name}</p>
                <span className="flex items-center gap-1.5 text-xs text-zinc-500"><Dot className={st.dot} />{st.label}</span>
              </div>
              <p className="mt-1 line-clamp-2 min-h-10 text-xs text-zinc-500">{a.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge className={a.mode === "autonome" ? "bg-brand-50 text-brand" : "bg-zinc-100 text-zinc-600"}>{a.mode === "autonome" ? "Autonome" : "Validation"}</Badge>
                <Badge className="bg-zinc-100 text-zinc-600">{skillCount(a.id)} skill(s)</Badge>
                <Badge className="bg-zinc-100 text-zinc-600">{a.model.replace("claude-", "")}</Badge>
              </div>
              <div className="mt-3 flex justify-between border-t border-zinc-100 pt-2 text-xs text-zinc-500">
                <span>{s?.runs ?? 0} exéc. ce mois{s?.errors ? <span className="text-red-600"> · {s.errors} err.</span> : null}</span>
                <span>{eur(s?.cost ?? 0, 2)}</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Dernière exécution : {dateTimeFr(a.last_run_at)}</p>
            </Link>
          );
        })}
      </div>
    </>
  );
}
