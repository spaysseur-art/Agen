import { createClient } from "@/lib/supabase/server";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const { data: s } = await db.from("skills").select("*").eq("id", id).single();
  if (!s) return new Response("Introuvable", { status: 404 });
  const { data: v } = await db.from("skill_versions").select("content").eq("skill_id", id).eq("version", s.current_version).single();
  const md = `---\nname: ${s.name}\ndescription: ${s.description ?? ""}\n---\n\n${v?.content ?? ""}\n`;
  return new Response(md, {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${s.slug}.md"` },
  });
}
