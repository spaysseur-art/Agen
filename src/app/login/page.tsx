"use client";
import { useActionState, useState } from "react";
import { signInWithPassword, setupPassword, signInWithEmail } from "@/app/actions/auth";

type State = null | { error?: string; ok?: boolean; email?: string };

export default function LoginPage() {
  const [tab, setTab] = useState<"password" | "setup" | "link">("password");
  const [pwState, pwAction, pwPending] = useActionState(signInWithPassword, null as State);
  const [suState, suAction, suPending] = useActionState(setupPassword, null as State);
  const [lkState, lkAction, lkPending] = useActionState(signInWithEmail, null as State);

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-sm p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded border border-ink text-xs font-bold">AP</div>
          <div>
            <p className="font-semibold text-ink">Arthur Picaud</p>
            <p className="text-xs text-zinc-500">Pilotage des agents</p>
          </div>
        </div>

        {tab === "password" && (
          <form action={pwAction} className="space-y-3">
            <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="username" className="input" /></div>
            <div><label className="label" htmlFor="password">Mot de passe</label><input id="password" name="password" type="password" required autoComplete="current-password" className="input" /></div>
            {pwState?.error && <p className="text-sm text-red-600">{pwState.error}</p>}
            <button className="btn-primary w-full" disabled={pwPending}>{pwPending ? "Connexion…" : "Se connecter"}</button>
            <button type="button" onClick={() => setTab("setup")} className="w-full text-xs text-brand hover:underline">Première connexion / nouveau mot de passe</button>
          </form>
        )}

        {tab === "setup" && (
          <form action={suAction} className="space-y-3">
            <p className="text-xs text-zinc-500">Entre le code de configuration que Claude t&apos;a donné, puis choisis ton mot de passe.</p>
            <div><label className="label">Email</label><input name="email" type="email" required autoComplete="username" className="input" /></div>
            <div><label className="label">Code de configuration</label><input name="code" required className="input font-mono uppercase" placeholder="XXXX-XXXX" /></div>
            <div><label className="label">Nouveau mot de passe (10 caractères min.)</label><input name="password" type="password" required minLength={10} autoComplete="new-password" className="input" /></div>
            <div><label className="label">Confirme le mot de passe</label><input name="confirm" type="password" required minLength={10} autoComplete="new-password" className="input" /></div>
            {suState?.error && <p className="text-sm text-red-600">{suState.error}</p>}
            <button className="btn-brand w-full" disabled={suPending}>{suPending ? "Enregistrement…" : "Définir mon mot de passe et entrer"}</button>
            <button type="button" onClick={() => setTab("password")} className="w-full text-xs text-zinc-500 hover:underline">← Retour</button>
          </form>
        )}

        {tab === "link" && (
          lkState?.ok ? <p className="text-sm text-zinc-700">Lien envoyé à <strong>{lkState.email}</strong>.</p> : (
            <form action={lkAction} className="space-y-3">
              <div><label className="label">Email</label><input name="email" type="email" required className="input" /></div>
              {lkState?.error && <p className="text-sm text-red-600">{lkState.error}</p>}
              <button className="btn-ghost w-full" disabled={lkPending}>{lkPending ? "Envoi…" : "Recevoir un lien par email"}</button>
              <button type="button" onClick={() => setTab("password")} className="w-full text-xs text-zinc-500 hover:underline">← Retour</button>
            </form>
          )
        )}
        {tab === "password" && <button type="button" onClick={() => setTab("link")} className="mt-4 w-full text-[11px] text-zinc-400 hover:underline">Recevoir plutôt un lien par email</button>}
      </div>
    </main>
  );
}
