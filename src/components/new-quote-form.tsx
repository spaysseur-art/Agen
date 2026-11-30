"use client";
import { useActionState, useState } from "react";
import { createQuoteFromBrief } from "@/app/actions/devis";

export function NewQuoteForm({ clients, defaultClient }: { clients: { id: string; name: string; company: string | null }[]; defaultClient?: string }) {
  const [state, action, pending] = useActionState(createQuoteFromBrief, null as null | { error?: string });
  const [mode, setMode] = useState<"new" | "existing">(clients.length ? "existing" : "new");
  return (
    <form action={action} className="space-y-6">
      <section className="card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">Client</h2>
          {clients.length > 0 && (
            <div className="flex gap-1 rounded-md bg-zinc-100 p-0.5 text-xs">
              <button type="button" onClick={() => setMode("existing")} className={`rounded px-2 py-1 ${mode === "existing" ? "bg-white shadow-sm" : ""}`}>Existant</button>
              <button type="button" onClick={() => setMode("new")} className={`rounded px-2 py-1 ${mode === "new" ? "bg-white shadow-sm" : ""}`}>Nouveau</button>
            </div>
          )}
        </div>
        {mode === "existing" ? (
          <select name="client_id" className="input" required defaultValue={defaultClient ?? ""}>
            <option value="">Choisir…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.company ? `${c.company} — ${c.name}` : c.name}</option>)}
          </select>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Nom du contact *</label><input name="client_name" required className="input" placeholder="Marius et Jeannette" /></div>
            <div><label className="label">Raison sociale</label><input name="client_company" className="input" placeholder="ADRIAMILLE" /></div>
            <div className="sm:col-span-2"><label className="label">Adresse</label><input name="client_address" className="input" placeholder="18 rue des Chapeliers, 22300 Lannion" /></div>
            <div><label className="label">Email</label><input name="client_email" type="email" className="input" /></div>
            <div><label className="label">Téléphone</label><input name="client_phone" className="input" /></div>
            <div><label className="label">SIRET (si professionnel)</label><input name="client_siret" className="input" /></div>
          </div>
        )}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="text-sm font-semibold text-ink">Demande du client</h2>
        <p className="text-xs text-zinc-500">Colle le mail ou tes notes d&apos;appel : type de site, nombre de pages, fonctionnalités, délais, budget évoqué…</p>
        <textarea name="brief" rows={10} required className="input" placeholder="Bonjour, je tiens une boutique de vêtements à Lannion et j'aimerais vendre en ligne…" />
      </section>

      {state?.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <div className="flex items-center gap-3">
        <button className="btn-brand" disabled={pending}>{pending ? "L'agent rédige puis vérifie le devis… (30 à 60 s)" : "Générer le devis"}</button>
        {pending && <span className="text-xs text-zinc-500">Ne ferme pas la page.</span>}
      </div>
    </form>
  );
}
