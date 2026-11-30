"use client";
import { useActionState, useState } from "react";
import { saveSkillVersion, testSkill } from "@/app/actions/skills";
import { SubmitButton } from "./submit-button";

type Props = {
  skill: { id: string; name: string; description: string | null; category: string | null };
  content: string;
  agents: { slug: string; name: string }[];
};

export function SkillEditor({ skill, content: initial, agents }: Props) {
  const [content, setContent] = useState(initial);
  const [test, testAction, testing] = useActionState(testSkill, null as null | { ok: boolean; with?: string; without?: string; cost?: number; error?: string });
  return (
    <div className="space-y-6">
      <form action={saveSkillVersion} className="card space-y-4 p-4">
        <input type="hidden" name="id" value={skill.id} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label">Nom</label><input name="name" defaultValue={skill.name} className="input" /></div>
          <div><label className="label">Catégorie</label><input name="category" defaultValue={skill.category ?? ""} className="input" /></div>
        </div>
        <div><label className="label">Description</label><input name="description" defaultValue={skill.description ?? ""} className="input" /></div>
        <div>
          <label className="label">Instructions (Markdown)</label>
          <textarea name="content" rows={22} value={content} onChange={(e) => setContent(e.target.value)} className="input font-mono text-xs leading-relaxed" />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1"><label className="label">Note de version</label><input name="change_note" className="input" placeholder="Ex. : ajout de la règle sur les acomptes" /></div>
          <SubmitButton pending="Enregistrement…">Enregistrer (nouvelle version)</SubmitButton>
        </div>
      </form>

      <form action={testAction} className="card space-y-3 p-4">
        <h2 className="text-sm font-semibold text-ink">Tester avant de valider</h2>
        <p className="text-xs text-zinc-500">Lance l&apos;agent deux fois, avec le texte ci-dessus et sans cette skill, pour comparer.</p>
        <input type="hidden" name="skill_id" value={skill.id} />
        <input type="hidden" name="content" value={content} />
        <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
          <select name="agent_slug" className="input">{agents.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select>
          <input name="input" required className="input" placeholder="Cas de test, ex. : Devis pour une refonte de site vitrine 6 pages pour un plombier" />
        </div>
        <button className="btn-ghost" disabled={testing}>{testing ? "Comparaison en cours…" : "Comparer avec / sans"}</button>
        {test && !test.ok && <p className="text-sm text-red-600">{test.error}</p>}
        {test?.ok && (
          <>
            <p className="text-xs text-zinc-400">Coût du test : {(test.cost ?? 0).toFixed(4)} €</p>
            <div className="grid gap-3 md:grid-cols-2">
              <div><p className="label">Avec la skill</p><pre className="max-h-96 overflow-auto rounded bg-brand-50 p-3 font-mono text-xs whitespace-pre-wrap">{test.with}</pre></div>
              <div><p className="label">Sans la skill</p><pre className="max-h-96 overflow-auto rounded bg-zinc-50 p-3 font-mono text-xs whitespace-pre-wrap">{test.without}</pre></div>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
