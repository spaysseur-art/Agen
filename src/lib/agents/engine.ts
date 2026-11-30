import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { estimateCostEur } from "./pricing";
import { getApiKey } from "@/lib/keys";
import { TOOLS, type ToolContext } from "./tools";
import type { Agent } from "@/lib/types";

export type LoadedSkill = { id: string; slug: string; name: string; version: number; content: string; examples: unknown[] };

export type RunOptions = {
  slug: string;
  task: string;                 // consigne de la tâche
  input: Record<string, unknown>; // données fournies à l'agent
  trigger?: string;
  isTest?: boolean;
  excludeSkillIds?: string[];   // pour comparer avec / sans une skill
  extraSkills?: LoadedSkill[];  // pour tester une version non publiée
  maxTokens?: number;
  useTools?: boolean;            // utiliser les outils cochés de l'agent (boucle d'actions)
  origin?: string;
};

export type RunResult<T = unknown> = { runId: string; agent: Agent; output: T; text: string; skills: LoadedSkill[]; costEur: number };

export class AgentError extends Error {
  constructor(message: string, public runId?: string) { super(message); }
}

/** Charge les skills actives d'un agent (version épinglée ou dernière version). */
export async function loadAgentSkills(db: SupabaseClient, agentId: string, exclude: string[] = []) {
  const { data: links } = await db
    .from("agent_skills")
    .select("skill_id, enabled, priority, pinned_version, skills(id, slug, name, current_version)")
    .eq("agent_id", agentId)
    .eq("enabled", true)
    .order("priority", { ascending: false });

  const skills: LoadedSkill[] = [];
  for (const l of (links ?? []) as any[]) {
    if (exclude.includes(l.skill_id) || !l.skills) continue;
    const version = l.pinned_version ?? l.skills.current_version;
    const { data: v } = await db
      .from("skill_versions")
      .select("content, examples, version")
      .eq("skill_id", l.skill_id)
      .eq("version", version)
      .maybeSingle();
    if (v) skills.push({ id: l.skills.id, slug: l.skills.slug, name: l.skills.name, version: v.version, content: v.content, examples: v.examples ?? [] });
  }
  return skills;
}

function buildSystemPrompt(agent: Agent, skills: LoadedSkill[]) {
  const parts = [
    `Tu es l'agent « ${agent.name} » de l'entreprise d'Arthur Picaud (conception & développement web, micro-entreprise, Lannion).`,
    agent.description ? `Ton rôle : ${agent.description}` : "",
    agent.system_prompt ?? "",
    "Réponds toujours en français. Quand un format JSON est demandé, réponds UNIQUEMENT avec un objet JSON valide, sans texte autour ni balises de code.",
    "N'invente jamais d'informations manquantes : signale-les.",
  ];
  for (const s of skills) {
    parts.push(`\n<skill name="${s.name}" version="${s.version}">\n${s.content.trim()}\n${
      s.examples?.length ? `\nExemples :\n${JSON.stringify(s.examples, null, 2)}` : ""
    }\n</skill>`);
  }
  return parts.filter(Boolean).join("\n");
}

export function extractJson<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?/m, "").replace(/```\s*$/m, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("La réponse de l'agent ne contient pas de JSON.");
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}

export async function log(db: SupabaseClient, agentId: string, runId: string | null, level: string, message: string, data?: unknown) {
  await db.from("agent_logs").insert({ agent_id: agentId, run_id: runId, level, message, data: data ?? null });
}

export async function notify(db: SupabaseClient, n: { agent_id?: string | null; level?: string; title: string; body?: string; link?: string }) {
  await db.from("notifications").insert({ level: "info", ...n });
}

/** Exécute un agent : charge ses skills, appelle Claude, enregistre run + logs + coût. */
export async function runAgent<T = unknown>(db: SupabaseClient, opts: RunOptions): Promise<RunResult<T>> {
  const { data: agent } = await db.from("agents").select("*").eq("slug", opts.slug).single<Agent>();
  if (!agent) throw new AgentError(`Agent « ${opts.slug} » introuvable.`);
  if (!opts.isTest && (agent.status === "disabled" || agent.status === "paused")) {
    throw new AgentError(`L'agent « ${agent.name} » est ${agent.status === "paused" ? "en pause" : "désactivé"}.`);
  }

  // Budget mensuel
  if (!opts.isTest && agent.monthly_budget_eur) {
    const since = new Date(); since.setDate(1); since.setHours(0, 0, 0, 0);
    const { data: costs } = await db.from("agent_runs").select("cost_eur").eq("agent_id", agent.id).gte("started_at", since.toISOString());
    const spent = (costs ?? []).reduce((s, r: any) => s + Number(r.cost_eur ?? 0), 0);
    if (spent >= Number(agent.monthly_budget_eur)) {
      await notify(db, { agent_id: agent.id, level: "warning", title: `${agent.name} : budget mensuel atteint`, body: `${spent.toFixed(2)} € dépensés sur ${agent.monthly_budget_eur} €.`, link: `/agents/${agent.slug}` });
      throw new AgentError(`Budget mensuel de l'agent « ${agent.name} » atteint.`);
    }
  }

  let skills = await loadAgentSkills(db, agent.id, opts.excludeSkillIds);
  if (opts.extraSkills?.length) {
    const ids = new Set(opts.extraSkills.map((s) => s.id));
    skills = [...skills.filter((s) => !ids.has(s.id)), ...opts.extraSkills];
  }

  const { data: run } = await db
    .from("agent_runs")
    .insert({
      agent_id: agent.id,
      trigger: opts.trigger ?? "manual",
      status: "running",
      input: { task: opts.task, ...opts.input },
      is_test: !!opts.isTest,
      skills_used: skills.map((s) => ({ id: s.id, name: s.name, version: s.version })),
    })
    .select("id")
    .single();
  const runId = run!.id as string;
  await log(db, agent.id, runId, "info", "Démarrage", { skills: skills.map((s) => `${s.name} v${s.version}`) });

  const apiKey = await getApiKey(db, "ANTHROPIC_API_KEY");
  if (!apiKey) {
    const msg = "Clé API Claude manquante : ajoute-la dans Paramètres > Clés API.";
    await db.from("agent_runs").update({ status: "error", error: msg, finished_at: new Date().toISOString() }).eq("id", runId);
    await log(db, agent.id, runId, "error", msg);
    throw new AgentError(msg, runId);
  }

  try {
    const anthropic = new Anthropic({ apiKey });
    const toolNames: string[] = opts.useTools ? ((agent.config as any)?.tools ?? []) : [];
    const tools = toolNames.map((n) => TOOLS[n]).filter(Boolean);
    const ctx: ToolContext = { db, agentId: agent.id, runId, origin: opts.origin };
    const messages: Anthropic.MessageParam[] = [
      { role: "user", content: `${opts.task}${Object.keys(opts.input).length ? `\n\nDonnées :\n${JSON.stringify(opts.input, null, 2)}` : ""}` },
    ];
    let tIn = 0, tOut = 0, text = "";
    for (let step = 0; step < 15; step++) {
      const response = await anthropic.messages.create({
        model: agent.model,
        max_tokens: opts.maxTokens ?? 4000,
        system: buildSystemPrompt(agent, skills),
        messages,
        ...(tools.length ? { tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema as Anthropic.Tool.InputSchema })) } : {}),
      });
      tIn += response.usage.input_tokens; tOut += response.usage.output_tokens;
      text = response.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n");
      const uses = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (response.stop_reason !== "tool_use" || !uses.length) break;
      messages.push({ role: "assistant", content: response.content });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const u of uses) {
        const tool = TOOLS[u.name];
        let out: unknown; let isError = false;
        try {
          if (!tool || !toolNames.includes(u.name)) throw new Error(`Outil « ${u.name} » non autorisé pour cet agent`);
          out = await tool.run(ctx, u.input as any);
        } catch (e) { out = { error: e instanceof Error ? e.message : String(e) }; isError = true; }
        await log(db, agent.id, runId, isError ? "warn" : "info", `Outil ${u.name}`, { input: u.input, output: typeof out === "string" ? out.slice(0, 2000) : out });
        results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out).slice(0, 30000), is_error: isError });
      }
      messages.push({ role: "user", content: results });
    }
    const costEur = estimateCostEur(agent.model, tIn, tOut);

    let output: unknown = text;
    try { output = extractJson(text); } catch { /* réponse texte libre */ }

    await db.from("agent_runs").update({
      status: "success", output: typeof output === "string" ? { text: output } : output,
      tokens_in: tIn, tokens_out: tOut, cost_eur: costEur, finished_at: new Date().toISOString(),
    }).eq("id", runId);
    await db.from("agents").update({ last_run_at: new Date().toISOString(), ...(agent.status === "error" ? { status: "active" } : {}) }).eq("id", agent.id);
    await log(db, agent.id, runId, "info", "Terminé", { tokens_in: tIn, tokens_out: tOut, cost_eur: Number(costEur.toFixed(4)) });

    return { runId, agent, output: output as T, text, skills, costEur };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.from("agent_runs").update({ status: "error", error: msg, finished_at: new Date().toISOString() }).eq("id", runId);
    await log(db, agent.id, runId, "error", msg);
    if (!opts.isTest) {
      // 3 erreurs consécutives => agent en erreur
      const { data: last } = await db.from("agent_runs").select("status").eq("agent_id", agent.id).eq("is_test", false).order("started_at", { ascending: false }).limit(3);
      if ((last ?? []).length === 3 && last!.every((r: any) => r.status === "error")) {
        await db.from("agents").update({ status: "error" }).eq("id", agent.id);
      }
      await notify(db, { agent_id: agent.id, level: "error", title: `${agent.name} : erreur`, body: msg, link: `/agents/${agent.slug}` });
    }
    throw new AgentError(msg, runId);
  }
}
