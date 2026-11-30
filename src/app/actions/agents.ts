"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runAgent } from "@/lib/agents/engine";
import { redirect } from "next/navigation";
import { slugify } from "@/lib/format";
import { TOOLS } from "@/lib/agents/tools";

export async function updateAgent(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  const slug = String(formData.get("slug"));
  const patch: Record<string, unknown> = {};
  for (const k of ["status", "mode", "model", "system_prompt", "schedule"]) {
    if (formData.has(k)) patch[k] = String(formData.get(k) ?? "") || null;
  }
  if (formData.has("monthly_budget_eur")) patch.monthly_budget_eur = Number(formData.get("monthly_budget_eur") || 0);
  await db.from("agents").update(patch).eq("id", id);
  revalidatePath(`/agents/${slug}`);
  revalidatePath("/agents");
  revalidatePath("/");
}

export async function setAgentSkill(formData: FormData) {
  const db = await createClient();
  const agentId = String(formData.get("agent_id"));
  const skillId = String(formData.get("skill_id"));
  const enabled = formData.get("enabled") === "1";
  if (enabled) {
    await db.from("agent_skills").upsert({ agent_id: agentId, skill_id: skillId, enabled: true });
  } else {
    await db.from("agent_skills").delete().eq("agent_id", agentId).eq("skill_id", skillId);
  }
  revalidatePath(`/agents/${formData.get("slug") ?? ""}`);
  revalidatePath(`/skills/${skillId}`);
}

export async function testAgent(_: unknown, formData: FormData) {
  const db = await createClient();
  const slug = String(formData.get("slug"));
  const input = String(formData.get("input") ?? "");
  try {
    const res = await runAgent(db, { slug, isTest: true, trigger: "test", task: input, input: {}, maxTokens: 3000, useTools: true });
    revalidatePath(`/agents/${slug}`);
    return { ok: true, text: res.text, cost: res.costEur };
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : String(e) };
  }
}

export async function setAgentTool(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id")); const slug = String(formData.get("slug"));
  const tool = String(formData.get("tool")); const on = formData.get("enabled") === "1";
  const { data: a } = await db.from("agents").select("config").eq("id", id).single();
  const cfg = (a?.config ?? {}) as Record<string, any>;
  const tools = new Set<string>(cfg.tools ?? []);
  if (on && TOOLS[tool]) tools.add(tool); else tools.delete(tool);
  await db.from("agents").update({ config: { ...cfg, tools: [...tools] } }).eq("id", id);
  revalidatePath(`/agents/${slug}`);
}

export async function createAgent(_: unknown, formData: FormData) {
  const db = await createClient();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Donne un nom à ton agent." };
  const slug = `${slugify(name)}-${Date.now().toString(36).slice(-4)}`;
  const tools = formData.getAll("tools").map(String).filter((t) => TOOLS[t]);
  const { data: agent, error } = await db.from("agents").insert({
    slug, name,
    description: String(formData.get("description") ?? "") || null,
    system_prompt: String(formData.get("system_prompt") ?? "") || null,
    icon: String(formData.get("icon") ?? "") || null,
    model: String(formData.get("model") ?? "claude-haiku-5-5"),
    mode: String(formData.get("mode") ?? "validation"),
    monthly_budget_eur: Number(formData.get("monthly_budget_eur") || 5),
    status: formData.get("activate") === "on" ? "active" : "paused",
    config: { tools, color: String(formData.get("color") ?? "#7c3aed") },
  }).select("id").single();
  if (error || !agent) return { error: error?.message ?? "Création impossible" };
  const skills = formData.getAll("skills").map(String);
  const { data: globals } = await db.from("skills").select("id").eq("is_global", true);
  const all = [...new Set([...skills, ...(globals ?? []).map((g: any) => g.id)])];
  if (all.length) await db.from("agent_skills").insert(all.map((skill_id) => ({ agent_id: agent.id, skill_id })));
  revalidatePath("/agents"); revalidatePath("/");
  redirect(`/agents/${slug}?nouveau=1`);
}
