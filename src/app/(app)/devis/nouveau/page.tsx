import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { NewQuoteForm } from "@/components/new-quote-form";

export const maxDuration = 120;

export default async function NewQuotePage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const db = await createClient();
  const { data: clients } = await db.from("clients").select("id, name, company").order("name");
  return (
    <div className="max-w-3xl">
      <PageHeader back={{ href: "/devis", label: "Devis" }} title="Nouveau devis"
        subtitle="L'agent Devis rédige à partir de ta grille, puis le Vérificateur contrôle et corrige." />
      <NewQuoteForm clients={clients ?? []} defaultClient={client} />
    </div>
  );
}
