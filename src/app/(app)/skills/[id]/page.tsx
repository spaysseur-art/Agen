import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { SkillEditor } from "@/components/skill-editor";
import { restoreSkillVersion } from "@/app/actions/skills";
import { setAgentSkill } from "@/app/actions/agents";
import { dateTimeFr } from "@/lib/format";

export default async function SkillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const { data: skill } = await db.from("skills").select("*").eq("id", id).single();
  if (!skill) notFound();
  const [{ data: versions }, { data: agents }, { data: links }] = await Promise.all([
    db.from("skill_versions").select("version, change_note, created_at, content").eq("skill_id", id).order("version", { ascending: false }),
    db.from("agents").select("id, slug, name, status").order("name"),
    db.from("agent_skills").select("agent_id").eq("skill_id", id).eq("enabled", true),
  ]);
  const current = versions?.find((v: any) => v.version === skill.current_version);
  const linked = new Set((links ?? []).map((l: any) => l.agent_id));

  return (
    <>
      <PageHeader back={{ href: "/skills", label: "Skills" }}
        title={<>{skill.name} <span className="text-sm font-normal text-zinc-400">v{skill.current_version}</span></>}
        subtitle={skill.description}
        actions={<a href={`/api/skills/${id}/export`} className="btn-ghost">Exporter .md</a>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SkillEditor key={skill.current_version} skill={skill} content={current?.content ?? ""}
            agents={(agents ?? []).filter((a: any) => linked.has(a.id)).concat((agents ?? []).filter((a: any) => !linked.has(a.id)))} />
        </div>
        <div className="space-y-6">
          <Card title="Agents qui l'utilisent">
            <ul className="space-y-1.5">
              {(agents ?? []).map((a: any) => {
                const on = linked.has(a.id);
                return (
                  <li key={a.id}>
                    <form action={setAgentSkill} className="flex items-center gap-2">
                      <input type="hidden" name="agent_id" value={a.id} /><input type="hidden" name="skill_id" value={id} />
                      <input type="hidden" name="slug" value={a.slug} /><input type="hidden" name="enabled" value={on ? "0" : "1"} />
                      <button className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] ${on ? "border-brand bg-brand text-white" : "border-zinc-300"}`}>{on ? "✓" : ""}</button>
                      <span className={`text-sm ${on ? "text-ink" : "text-zinc-500"}`}>{a.name}</span>
                    </form>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card title="Historique des versions">
            <ul className="space-y-3">
              {(versions ?? []).map((v: any) => (
                <li key={v.version} className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ink">v{v.version} {v.version === skill.current_version && <Badge className="ml-1 bg-brand-50 text-brand">active</Badge>}</p>
                    <p className="text-xs text-zinc-500">{v.change_note ?? "—"}</p>
                    <p className="text-[11px] text-zinc-400">{dateTimeFr(v.created_at)}</p>
                  </div>
                  {v.version !== skill.current_version && (
                    <form action={restoreSkillVersion}>
                      <input type="hidden" name="id" value={id} /><input type="hidden" name="version" value={v.version} />
                      <SubmitButton className="btn-ghost px-2 py-1 text-xs">Restaurer</SubmitButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
