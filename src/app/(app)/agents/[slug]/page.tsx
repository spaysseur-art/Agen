import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Dot, Empty, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { AgentTest } from "@/components/agent-test";
import { updateAgent, setAgentSkill, setAgentTool } from "@/app/actions/agents";
import { TOOL_LIST } from "@/lib/agents/tools";
import { AgentIcon } from "@/components/agent-icon";
import { AGENT_COLORS } from "@/lib/types";
import { AGENT_STATUS, MODELS, type Agent } from "@/lib/types";
import { dateTimeFr, eur } from "@/lib/format";

const RUN_STATUS: Record<string, string> = {
  success: "bg-emerald-50 text-emerald-700", error: "bg-red-50 text-red-700", running: "bg-blue-50 text-blue-700",
  awaiting_approval: "bg-amber-50 text-amber-800", queued: "bg-zinc-100 text-zinc-600", cancelled: "bg-zinc-100 text-zinc-500",
};

export default async function AgentPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ nouveau?: string }> }) {
  const { slug } = await params;
  const { nouveau } = await searchParams;
  const db = await createClient();
  const { data: agent } = await db.from("agents").select("*").eq("slug", slug).single<Agent>();
  if (!agent) notFound();

  const [{ data: runs }, { data: logs }, { data: skills }, { data: links }] = await Promise.all([
    db.from("agent_runs").select("*").eq("agent_id", agent.id).order("started_at", { ascending: false }).limit(20),
    db.from("agent_logs").select("*").eq("agent_id", agent.id).order("created_at", { ascending: false }).limit(40),
    db.from("skills").select("id, name, description, current_version, is_global").order("name"),
    db.from("agent_skills").select("skill_id, enabled").eq("agent_id", agent.id),
  ]);
  const linked = new Set((links ?? []).filter((l: any) => l.enabled).map((l: any) => l.skill_id));
  const st = AGENT_STATUS[agent.status];
  const monthCost = (runs ?? []).filter((r: any) => new Date(r.started_at).getMonth() === new Date().getMonth()).reduce((t: number, r: any) => t + Number(r.cost_eur ?? 0), 0);

  const toggle = (status: string, label: string, cls = "btn-ghost") => (
    <form action={updateAgent}>
      <input type="hidden" name="id" value={agent.id} /><input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton className={cls}>{label}</SubmitButton>
    </form>
  );

  return (
    <>
      <PageHeader back={{ href: "/agents", label: "Agents" }}
        title={<span className="flex items-center gap-3"><AgentIcon icon={agent.icon} color={AGENT_COLORS[agent.slug] ?? (agent.config as any)?.color ?? "#71717a"} size={16} />{agent.name}<span className="flex items-center gap-1.5 text-sm font-normal text-zinc-500"><Dot className={st.dot} />{st.label}</span></span>}
        subtitle={agent.description}
        actions={<>
          {agent.status === "active" ? toggle("paused", "Mettre en pause") : toggle("active", agent.status === "error" ? "Réactiver" : "Activer", "btn-brand")}
          {agent.status !== "disabled" && toggle("disabled", "Désactiver")}
        </>} />

      {nouveau && (
        <div className="mb-6 rounded-lg border border-brand/30 bg-brand-50 p-4 text-sm text-brand">
          🎉 Agent créé ! Teste-le dans le cadre « Tester l&apos;agent » à droite, puis ajuste ses instructions, skills et outils.
        </div>
      )}
      {agent.status === "error" && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Cet agent a échoué 3 fois de suite. Consulte les logs ci-dessous, corrige (clé API, skill, prompt), puis réactive-le.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Réglages">
            <form action={updateAgent} className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="id" value={agent.id} /><input type="hidden" name="slug" value={slug} />
              <div>
                <label className="label">Niveau d&apos;autonomie</label>
                <select name="mode" defaultValue={agent.mode} className="input">
                  <option value="validation">Validation — je valide avant chaque action</option>
                  <option value="autonome">Autonome — agit seul, je surveille</option>
                </select>
              </div>
              <div>
                <label className="label">Modèle IA</label>
                <select name="model" defaultValue={agent.model} className="input">
                  {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Budget mensuel max (€)</label>
                <input name="monthly_budget_eur" type="number" step="0.5" min="0" defaultValue={agent.monthly_budget_eur ?? 5} className="input" />
                <p className="mt-1 text-[11px] text-zinc-400">Ce mois : {eur(monthCost, 2)}. L&apos;agent s&apos;arrête au-delà.</p>
              </div>
              <div>
                <label className="label">Planification (cron)</label>
                <input name="schedule" defaultValue={agent.schedule ?? ""} className="input font-mono" placeholder="Déclenché à la demande" />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Instructions spécifiques (en plus des skills)</label>
                <textarea name="system_prompt" rows={4} defaultValue={agent.system_prompt ?? ""} className="input" placeholder="Ex. : Toujours proposer le pack SEO aux commerces locaux." />
              </div>
              <div className="sm:col-span-2"><SubmitButton pending="Enregistrement…">Enregistrer</SubmitButton></div>
            </form>
          </Card>

          <Card title="Exécutions récentes">
            {runs?.length ? (
              <div className="divide-y divide-zinc-100">
                {runs.map((r: any) => (
                  <details key={r.id} className="group py-2">
                    <summary className="flex cursor-pointer list-none items-center gap-3 text-sm">
                      <Badge className={RUN_STATUS[r.status]}>{r.status}</Badge>
                      {r.is_test && <Badge className="bg-violet-50 text-violet-700">test</Badge>}
                      <span className="text-zinc-600">{r.trigger}</span>
                      <span className="flex-1 truncate text-xs text-zinc-400">{(r.skills_used ?? []).map((s: any) => `${s.name} v${s.version}`).join(" · ")}</span>
                      <span className="text-xs text-zinc-500">{Number(r.cost_eur ?? 0).toFixed(4)} €</span>
                      <span className="w-24 text-right text-xs text-zinc-400">{dateTimeFr(r.started_at)}</span>
                    </summary>
                    <div className="mt-2 grid gap-2 text-xs md:grid-cols-2">
                      <pre className="max-h-64 overflow-auto rounded bg-zinc-50 p-2 font-mono whitespace-pre-wrap">{JSON.stringify(r.input, null, 2)}</pre>
                      <pre className={`max-h-64 overflow-auto rounded p-2 font-mono whitespace-pre-wrap ${r.error ? "bg-red-50 text-red-700" : "bg-zinc-50"}`}>{r.error ?? JSON.stringify(r.output, null, 2)}</pre>
                    </div>
                  </details>
                ))}
              </div>
            ) : <Empty>Aucune exécution pour l&apos;instant</Empty>}
          </Card>

          <Card title="Logs">
            {logs?.length ? (
              <ul className="space-y-1 font-mono text-xs">
                {logs.map((l: any) => (
                  <li key={l.id} className="flex gap-2">
                    <span className="text-zinc-400">{dateTimeFr(l.created_at)}</span>
                    <span className={l.level === "error" ? "text-red-600" : l.level === "warn" ? "text-amber-600" : "text-zinc-500"}>{l.level.toUpperCase()}</span>
                    <span className="text-zinc-800">{l.message}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty>Aucun log</Empty>}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Skills de l'agent" actions={<Link href="/skills/nouveau" className="text-xs text-zinc-500 hover:text-ink">+ Créer</Link>}>
            <ul className="space-y-2">
              {(skills ?? []).map((s: any) => {
                const on = linked.has(s.id);
                return (
                  <li key={s.id} className="flex items-start gap-2">
                    <form action={setAgentSkill}>
                      <input type="hidden" name="agent_id" value={agent.id} /><input type="hidden" name="skill_id" value={s.id} />
                      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="enabled" value={on ? "0" : "1"} />
                      <button title={on ? "Retirer" : "Ajouter"} className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded border text-[10px] ${on ? "border-brand bg-brand text-white" : "border-zinc-300 bg-white"}`}>{on ? "✓" : ""}</button>
                    </form>
                    <div className="min-w-0">
                      <Link href={`/skills/${s.id}`} className="text-sm text-ink hover:underline">{s.name}</Link>
                      <span className="ml-1 text-[11px] text-zinc-400">v{s.current_version}</span>
                      <p className="truncate text-xs text-zinc-500">{s.description}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title="Outils (actions réelles)">
            <ul className="space-y-2">
              {TOOL_LIST.map((t) => {
                const on = ((agent.config as any)?.tools ?? []).includes(t.name);
                return (
                  <li key={t.name}>
                    <form action={setAgentTool} className="flex items-start gap-2">
                      <input type="hidden" name="id" value={agent.id} /><input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="tool" value={t.name} /><input type="hidden" name="enabled" value={on ? "0" : "1"} />
                      <button className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${on ? "border-violet-600 bg-violet-600 text-white" : "border-zinc-300 bg-white"}`}>{on ? "✓" : ""}</button>
                      <span className="min-w-0"><span className={`text-sm ${on ? "text-ink" : "text-zinc-500"}`}>{t.label}</span> <span className="text-[10px] text-zinc-400">{t.risk}</span></span>
                    </form>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title="Tester l'agent">
            <AgentTest slug={slug} />
          </Card>
        </div>
      </div>
    </>
  );
}
