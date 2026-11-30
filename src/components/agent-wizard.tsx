"use client";
import { useActionState, useState } from "react";
import { createAgent } from "@/app/actions/agents";
import { AgentIcon } from "./agent-icon";
import { MODELS } from "@/lib/types";

type Tool = { name: string; label: string; category: string; description: string; risk: string };
const ICONS = ["target", "mail", "receipt", "kanban", "user-plus", "wrench", "activity", "pen-line", "calculator", "eye", "file-text", "shield-check"];
const COLORS = ["#7c3aed", "#2563eb", "#0891b2", "#1f7a5c", "#65a30d", "#ca8a04", "#b45309", "#dc2626", "#db2777", "#475569"];
const RISK: Record<string, string> = { lecture: "bg-zinc-100 text-zinc-600", ecriture: "bg-sky-50 text-sky-700", envoi: "bg-amber-50 text-amber-800" };
const STEPS = ["Identité", "Instructions", "Skills", "Outils", "Réglages"];

export function AgentWizard({ tools, skills }: { tools: Tool[]; skills: { id: string; name: string; description: string | null; is_global: boolean }[] }) {
  const [step, setStep] = useState(0);
  const [icon, setIcon] = useState("target");
  const [color, setColor] = useState(COLORS[0]);
  const [name, setName] = useState("");
  const [state, action, pending] = useActionState(createAgent, null as null | { error?: string });
  const cats = [...new Set(tools.map((t) => t.category))];

  return (
    <form action={action} className="space-y-6">
      <ol className="flex gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button type="button" onClick={() => setStep(i)} className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition ${i === step ? "border-brand bg-brand-50 text-brand" : i < step ? "border-zinc-200 bg-white text-ink" : "border-zinc-100 bg-zinc-50 text-zinc-400"}`}>
              <span className="font-semibold">{i + 1}.</span> {s}
            </button>
          </li>
        ))}
      </ol>
      <input type="hidden" name="icon" value={icon} /><input type="hidden" name="color" value={color} />

      <section className={step === 0 ? "card space-y-4 p-5" : "hidden"}>
        <div className="flex items-center gap-4">
          <AgentIcon icon={icon} color={color} size={22} />
          <div className="flex-1"><label className="label">Nom de l&apos;agent</label><input name="name" value={name} onChange={(e) => setName(e.target.value)} required className="input text-base" placeholder="Ex. : Agent Avis Google" /></div>
        </div>
        <div><label className="label">Son rôle en une phrase</label><input name="description" className="input" placeholder="Ex. : Repère les clients satisfaits et leur demande un avis Google." /></div>
        <div><label className="label">Icône</label><div className="flex flex-wrap gap-2">{ICONS.map((i) => <button type="button" key={i} onClick={() => setIcon(i)} className={`rounded-lg p-0.5 ${icon === i ? "ring-2 ring-brand" : ""}`}><AgentIcon icon={i} color={color} size={14} /></button>)}</div></div>
        <div><label className="label">Couleur</label><div className="flex gap-2">{COLORS.map((c) => <button type="button" key={c} onClick={() => setColor(c)} className={`h-7 w-7 rounded-full ${color === c ? "ring-2 ring-offset-2" : ""}`} style={{ background: c }} />)}</div></div>
      </section>

      <section className={step === 1 ? "card space-y-3 p-5" : "hidden"}>
        <label className="label">Instructions : ce que l&apos;agent doit faire, comment, et ce qu&apos;il ne doit jamais faire</label>
        <textarea name="system_prompt" rows={10} className="input text-sm" placeholder={"Ex. :\n- Chaque lundi, liste les clients dont le site a été livré il y a plus de 15 jours.\n- Rédige un message court et chaleureux pour leur demander un avis Google.\n- Ne jamais relancer plus d'une fois."} />
        <p className="text-[11px] text-zinc-500">Astuce : les savoir-faire réutilisables (ton, méthode, grille…) vont plutôt dans des Skills, à l&apos;étape suivante.</p>
      </section>

      <section className={step === 2 ? "card space-y-2 p-5" : "hidden"}>
        <p className="mb-2 text-xs text-zinc-500">Coche les skills à donner à l&apos;agent. Les skills globales sont ajoutées automatiquement.</p>
        {skills.map((s) => (
          <label key={s.id} className={`flex items-start gap-3 rounded-lg border p-3 ${s.is_global ? "border-brand/30 bg-brand-50" : "border-zinc-100 hover:border-zinc-300"}`}>
            <input type="checkbox" name="skills" value={s.id} defaultChecked={s.is_global} disabled={s.is_global} className="mt-0.5" />
            <span><span className="text-sm font-medium text-ink">{s.name}</span>{s.is_global && <span className="ml-2 text-[11px] text-brand">globale</span>}<span className="block text-xs text-zinc-500">{s.description}</span></span>
          </label>
        ))}
      </section>

      <section className={step === 3 ? "card space-y-4 p-5" : "hidden"}>
        <p className="text-xs text-zinc-500">Les outils sont les actions réelles que l&apos;agent peut faire. Sans outil, il ne fait que réfléchir et rédiger. Les outils « envoi » passent toujours par ta validation tant que l&apos;agent est en mode Validation.</p>
        {cats.map((cat) => (
          <div key={cat}>
            <p className="mb-2 text-xs font-semibold text-zinc-500">{cat}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {tools.filter((t) => t.category === cat).map((t) => (
                <label key={t.name} className="flex items-start gap-3 rounded-lg border border-zinc-100 p-3 hover:border-zinc-300">
                  <input type="checkbox" name="tools" value={t.name} className="mt-0.5" />
                  <span><span className="text-sm font-medium text-ink">{t.label}</span> <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${RISK[t.risk]}`}>{t.risk}</span><span className="block text-xs text-zinc-500">{t.description}</span></span>
                </label>
              ))}
            </div>
          </div>
        ))}
        <p className="text-[11px] text-zinc-400">Il te manque un outil (Gmail, agenda, facture…) ? Demande-le à Claude : il l&apos;ajoutera à cette liste.</p>
      </section>

      <section className={step === 4 ? "card grid gap-4 p-5 sm:grid-cols-2" : "hidden"}>
        <div><label className="label">Modèle IA</label><select name="model" className="input" defaultValue="claude-haiku-5-5">{MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></div>
        <div><label className="label">Autonomie</label><select name="mode" className="input"><option value="validation">Validation — je valide avant chaque action</option><option value="autonome">Autonome</option></select></div>
        <div><label className="label">Budget mensuel max (€)</label><input name="monthly_budget_eur" type="number" min={0} step={0.5} defaultValue={5} className="input" /></div>
        <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" name="activate" defaultChecked /> Activer tout de suite</label>
      </section>

      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <div className="flex justify-between">
        <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} className="btn-ghost" disabled={step === 0}>← Précédent</button>
        {step < STEPS.length - 1
          ? <button type="button" onClick={() => setStep((s) => s + 1)} className="btn-primary" disabled={!name}>Suivant →</button>
          : <button className="btn-brand" disabled={pending || !name}>{pending ? "Création…" : "Créer l'agent et le tester"}</button>}
      </div>
    </form>
  );
}
