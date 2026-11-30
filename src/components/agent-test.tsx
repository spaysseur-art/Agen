"use client";
import { useActionState } from "react";
import { testAgent } from "@/app/actions/agents";

export function AgentTest({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(testAgent, null as null | { ok: boolean; text: string; cost?: number });
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="slug" value={slug} />
      <textarea name="input" rows={3} className="input" placeholder="Ex. : Un restaurant à Lannion veut un site vitrine de 4 pages avec menu et réservation." required />
      <button className="btn-ghost" disabled={pending}>{pending ? "L'agent réfléchit…" : "Lancer un test (non enregistré comme vrai travail)"}</button>
      {state && (
        <div className={`rounded-md border p-3 text-xs ${state.ok ? "border-zinc-200 bg-zinc-50" : "border-red-200 bg-red-50 text-red-700"}`}>
          {state.ok && <p className="mb-1 text-zinc-400">Coût : {(state.cost ?? 0).toFixed(4)} €</p>}
          <pre className="whitespace-pre-wrap font-mono">{state.text}</pre>
        </div>
      )}
    </form>
  );
}
