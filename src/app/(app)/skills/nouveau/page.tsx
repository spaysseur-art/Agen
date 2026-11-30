import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { SkillCreateForm } from "@/components/skill-create-form";

export default async function NewSkillPage() {
  const db = await createClient();
  const { data: agents } = await db.from("agents").select("id, name").order("name");
  return (
    <div className="max-w-3xl">
      <PageHeader back={{ href: "/skills", label: "Skills" }} title="Nouvelle skill" subtitle="Décris-la à l'IA, écris-la toi-même ou importe un fichier .md." />
      <SkillCreateForm agents={agents ?? []} />
    </div>
  );
}
