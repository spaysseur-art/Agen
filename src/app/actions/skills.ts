"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { runAgent, type LoadedSkill } from "@/lib/agents/engine";
import { slugify } from "@/lib/format";
import { getApiKey } from "@/lib/keys";

function parseFrontmatter(md: string) {
  const m = md.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (!m) return { meta: {} as Record<string, string>, body: md };
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
  return { meta, body: m[2] };
}

export async function createSkill(formData: FormData) {
  const db = await createClient();
  let name = String(formData.get("name") ?? "").trim();
  let description = String(formData.get("description") ?? "").trim();
  let content = String(formData.get("content") ?? "").trim();
  const category = String(formData.get("category") ?? "") || null;
  const isGlobal = formData.get("is_global") === "on";

  // Import .md (format compatible skills Claude : frontmatter name/description)
  const file = formData.get("file");
  if (file && typeof file === "object" && "text" in file && (file as File).size > 0) {
    const { meta, body } = parseFrontmatter(await (file as File).text());
    name = name || meta.name || (file as File).name.replace(/\.md$/i, "");
    description = description || meta.description || "";
    content = content || body.trim();
  }
  if (!name || !content) throw new Error("Nom et contenu requis.");

  const { data: skill, error } = await db.from("skills")
    .insert({ slug: `${slugify(name)}-${Date.now().toString(36)}`, name, description, category, is_global: isGlobal, current_version: 1 })
    .select("id").single();
  if (error) throw new Error(error.message);
  await db.from("skill_versions").insert({ skill_id: skill.id, version: 1, content, change_note: "Création" });

  if (isGlobal) {
    const { data: agents } = await db.from("agents").select("id");
    await db.from("agent_skills").upsert((agents ?? []).map((a: any) => ({ agent_id: a.id, skill_id: skill.id })));
  }
  const agentIds = formData.getAll("agent_ids").map(String).filter(Boolean);
  if (agentIds.length) await db.from("agent_skills").upsert(agentIds.map((agent_id) => ({ agent_id, skill_id: skill.id })));

  revalidatePath("/skills");
  redirect(`/skills/${skill.id}`);
}

export async function draftSkillWithAI(_: unknown, formData: FormData) {
  const idea = String(formData.get("idea") ?? "").trim();
  if (!idea) return { error: "Décris la skill en une phrase." };
  const key = await getApiKey(await createClient(), "ANTHROPIC_API_KEY");
  if (!key) return { error: "Clé API Claude manquante : ajoute-la dans Paramètres > Clés API." };
  const anthropic = new Anthropic({ apiKey: key });
  const res = await anthropic.messages.create({
    model: "claude-sonnet-5-5",
    max_tokens: 2500,
    system:
      "Tu rédiges des « skills » pour des agents IA d'un freelance en création de sites web (micro-entreprise, Lannion). " +
      "Une skill = des instructions Markdown claires, actionnables, avec règles, étapes et format de sortie si pertinent. " +
      'Réponds UNIQUEMENT en JSON : {"name":"...","description":"une phrase","content":"markdown"}.',
    messages: [{ role: "user", content: idea }],
  });
  const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
  try {
    const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return { name: j.name as string, description: j.description as string, content: j.content as string };
  } catch {
    return { error: "Réponse illisible, réessaie." };
  }
}

export async function saveSkillVersion(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  const content = String(formData.get("content") ?? "").trim();
  const note = String(formData.get("change_note") ?? "") || null;
  const { data: skill } = await db.from("skills").select("current_version").eq("id", id).single();
  const { data: last } = await db.from("skill_versions").select("version").eq("skill_id", id).order("version", { ascending: false }).limit(1).single();
  const { data: cur } = await db.from("skill_versions").select("content").eq("skill_id", id).eq("version", skill!.current_version).single();

  await db.from("skills").update({
    name: String(formData.get("name") ?? ""), description: String(formData.get("description") ?? ""),
    category: String(formData.get("category") ?? "") || null,
  }).eq("id", id);

  if (cur?.content.trim() !== content) {
    const version = (last?.version ?? 0) + 1;
    await db.from("skill_versions").insert({ skill_id: id, version, content, change_note: note });
    await db.from("skills").update({ current_version: version }).eq("id", id);
  }
  revalidatePath(`/skills/${id}`);
  revalidatePath("/skills");
}

export async function restoreSkillVersion(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  await db.from("skills").update({ current_version: Number(formData.get("version")) }).eq("id", id);
  revalidatePath(`/skills/${id}`);
}

export async function testSkill(_: unknown, formData: FormData) {
  const db = await createClient();
  const skillId = String(formData.get("skill_id"));
  const slug = String(formData.get("agent_slug"));
  const task = String(formData.get("input") ?? "");
  const draft = String(formData.get("content") ?? "");
  const { data: skill } = await db.from("skills").select("id, slug, name, current_version").eq("id", skillId).single();
  const withSkill: LoadedSkill = { id: skill!.id, slug: skill!.slug, name: skill!.name, version: skill!.current_version, content: draft, examples: [] };
  try {
    const [a, b] = await Promise.all([
      runAgent(db, { slug, isTest: true, trigger: "test-skill", task, input: {}, extraSkills: [withSkill], maxTokens: 2500 }),
      runAgent(db, { slug, isTest: true, trigger: "test-skill", task, input: {}, excludeSkillIds: [skillId], maxTokens: 2500 }),
    ]);
    return { ok: true, with: a.text, without: b.text, cost: a.costEur + b.costEur };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
