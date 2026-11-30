import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PdfViewer } from "@/components/pdf-viewer";

export default async function ApercuPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const { data: claims } = await db.auth.getClaims();
  if (!claims?.claims) redirect("/login");
  const { data: q } = await db.from("quotes").select("number, updated_at").eq("id", id).maybeSingle();
  if (!q) notFound();
  const src = `/api/devis/${id}/pdf?v=${encodeURIComponent(q.updated_at)}`;

  return (
    <main className="min-h-screen bg-zinc-300/60">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white/90 px-6 py-3 backdrop-blur">
        <Link href={`/devis/${id}`} className="text-sm text-zinc-600 hover:text-ink">← Retour au devis {q.number}</Link>
        <div className="flex gap-2">
          <a href={src} target="_blank" className="btn-ghost">Ouvrir dans un onglet</a>
          <a href={`/api/devis/${id}/pdf?download=1`} className="btn-brand">Télécharger</a>
        </div>
      </div>
      <div className="mx-auto max-w-[900px] px-4 py-8">
        <PdfViewer src={src} title={`Devis ${q.number}`} className="shadow-xl" />
      </div>
    </main>
  );
}
