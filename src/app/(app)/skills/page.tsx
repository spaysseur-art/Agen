import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { dateTimeFr } from "@/lib/format";

export default async function SkillsPage() {
  const db = await createClient();
  const [{ data: skills }, { data: links }] = await Promise.all([
    db.from("skills").select("*").order("category").order("name"),
    db.from("agent_skills").select("skill_id, agents(name)").eq("enabled", true),
  ]);
  const agentsOf = (id: string) => (links ?? []).filter((l: any) => l.skill_id === id).map((l: any) => l.agents?.name);

  return (
    <>
      <PageHeader title="Skills" subtitle="Les savoir-faire que tu donnes à tes agents. Chaque modification crée une nouvelle version."
        actions={<Link href="/skills/nouveau" className="btn-brand">+ Nouvelle skill</Link>} />
      <div className="card divide-y divide-zinc-100">
        {skills?.length ? skills.map((s: any) => {
          const ag = agentsOf(s.id);
          return (
            <Link key={s.id} href={`/skills/${s.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-zinc-50/60">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{s.name} <span className="text-xs font-normal text-zinc-400">v{s.current_version}</span></p>
                <p className="truncate text-xs text-zinc-500">{s.description}</p>
              </div>
              {s.is_global && <Badge className="bg-brand-50 text-brand">Tous les agents</Badge>}
              {s.category && <Badge className="bg-zinc-100 text-zinc-600">{s.category}</Badge>}
              <span className="hidden w-56 truncate text-right text-xs text-zinc-500 md:block">{s.is_global ? "" : ag.join(", ") || "Aucun agent"}</span>
              <span className="w-24 text-right text-xs text-zinc-400">{dateTimeFr(s.updated_at)}</span>
            </Link>
          );
        }) : <Empty>Aucune skill</Empty>}
      </div>
    </>
  );
}
