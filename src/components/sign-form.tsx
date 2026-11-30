"use client";
import { useActionState } from "react";
import { signQuote } from "@/app/actions/public-quote";

export function SignForm({ token, total, monthly }: { token: string; total: string; monthly: string }) {
  const [state, action, pending] = useActionState(signQuote, null as null | { ok?: boolean; error?: string });
  if (state?.ok) return <div className="rounded-lg bg-emerald-50 p-5 text-sm text-emerald-800">Merci ! Le devis est signé. Vous allez recevoir la facture d&apos;acompte prochainement.</div>;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="card flex cursor-pointer gap-3 p-4 has-checked:border-brand has-checked:bg-brand-50">
          <input type="radio" name="formula" value="A" className="mt-1" />
          <span><strong className="block text-sm text-ink">A — Sans abonnement</strong><span className="text-xs text-zinc-500">{total} HT, une fois</span></span>
        </label>
        <label className="card flex cursor-pointer gap-3 p-4 has-checked:border-brand has-checked:bg-brand-50">
          <input type="radio" name="formula" value="B" className="mt-1" />
          <span><strong className="block text-sm text-ink">B — Avec abonnement</strong><span className="text-xs text-zinc-500">{total} HT puis {monthly} HT / mois</span></span>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Nom, prénom et fonction</label><input name="signed_by" className="input" placeholder="Camille Kerbiriou, gérante" /></div>
        <div><label className="label">Recopiez « Bon pour accord »</label><input name="agree" className="input" placeholder="Bon pour accord" /></div>
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <p className="text-xs text-zinc-500">En signant, vous acceptez le devis et ses conditions, dont l&apos;acompte à la commande.</p>
      <button className="btn-brand" disabled={pending}>{pending ? "Signature…" : "Signer le devis"}</button>
    </form>
  );
}
