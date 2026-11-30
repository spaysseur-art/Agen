import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { AgentWizard } from "@/components/agent-wizard";
import { TOOL_LIST } from "@/lib/agents/tools";

export default async function NewAgentPage() {
  const db = await createClient();
  const { data: skills } = await db.from("skills").select("id, name, description, is_global").order("name");
  return (
    <div className="max-w-4xl">
      <PageHeader back={{ href: "/agents", label: "Agents" }} title="Atelier — nouvel agent" subtitle="En 5 étapes : identité, instructions, skills, outils, réglages. Tu pourras le tester juste après." />
      <AgentWizard tools={TOOL_LIST} skills={skills ?? []} />
    </div>
  );
}
