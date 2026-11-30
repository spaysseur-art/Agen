"use client";
import { useActionState, useState } from "react";
import { createSkill, draftSkillWithAI } from "@/app/actions/skills";
import { SubmitButton } from "./submit-button";

export function SkillCreateForm({ agents }: { agents: { id: string; name: string }[] }) {
  const [tab, setTab] = useState<"ia" | "manuel" | "import">("ia");
  const [draft, draftAction, drafting] = useActionState(draftSkillWithAI, null as null | { error?: string; name?: string; description?: string; content?: string });
  const [name, setName] = useState(""); const [desc, setDesc] = useState(""); const [content, setContent] = useState("");
  const [applied, setApplied] = useState<unknown>(null);
  if (draft && !draft.error && draft !== applied) {
    setApplied(draft); setName(draft.name ?? ""); setDesc(draft.description ?? ""); setContent(draft.content ?? ""); setTab("manuel");
  }

  const tabs = [["ia", "Rédiger avec l'IA"], ["manuel", "Écrire / modifier"], ["import", "Importer un .md"]] as const;
  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-lg bg-zinc-100 p-1 text-sm">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`flex-1 rounded-md px-3 py-1.5 ${tab === k ? "bg-white font-medium shadow-sm" : "text-zinc-500"}`}>{l}</button>
        ))}
      </div>

      {tab === "ia" && (
        <form action={draftAction} className="card space-y-3 p-4">
          <label className="label">Décris ce que la skill doit apprendre à l&apos;agent</label>
          <textarea name="idea" rows={4} className="input" placeholder="Ex. : Comment répondre à un prospect qui trouve le devis trop cher, en proposant de réduire le périmètre plutôt que de baisser le prix." />
          {draft?.error && <p className="text-sm text-red-600">{draft.error}</p>}
          <button className="btn-brand" disabled={drafting}>{drafting ? "Rédaction en cours…" : "Générer une première version"}</button>
        </form>
      )}

      {tab !== "ia" && (
        <form action={createSkill} className="card space-y-4 p-4">
          {tab === "import" ? (
            <div>
              <label className="label">Fichier .md (frontmatter name / description accepté)</label>
              <input type="file" name="file" accept=".md,text/markdown" className="input" required />
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label">Nom</label><input name="name" required value={name} onChange={(e) => setName(e.target.value)} className="input" /></div>
                <div><label className="label">Catégorie</label><input name="category" className="input" placeholder="devis, prospection, global…" /></div>
              </div>
              <div><label className="label">Description (une phrase)</label><input name="description" value={desc} onChange={(e) => setDesc(e.target.value)} className="input" /></div>
              <div><label className="label">Instructions (Markdown)</label><textarea name="content" required rows={16} value={content} onChange={(e) => setContent(e.target.value)} className="input font-mono text-xs" /></div>
            </>
          )}
          <div>
            <label className="label">Attribuer aux agents</label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {agents.map((a) => (
                <label key={a.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="agent_ids" value={a.id} /> {a.name}</label>
              ))}
            </div>
            <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" name="is_global" /> Skill globale (tous les agents, y compris les futurs)</label>
          </div>
          <SubmitButton pending="Création…">Créer la skill</SubmitButton>
        </form>
      )}
    </div>
  );
}
