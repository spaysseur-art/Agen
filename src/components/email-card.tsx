"use client";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { emailAction } from "@/app/actions/prospection";
import { SubmitButton } from "./submit-button";

export function EmailCard({ e, gmailUrl, sendMode }: { e: { id: string; subject: string; body: string; step: number; status: string; prospects: any }; gmailUrl: string; sendMode: string }) {
  const [subject, setSubject] = useState(e.subject);
  const [body, setBody] = useState(e.body);
  const p = e.prospects ?? {};
  return (
    <form className="card p-4">
      <input type="hidden" name="id" value={e.id} />
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <a href={`/prospects/${p.id}`} className="font-semibold text-ink hover:underline">{p.company}</a>
        <span className="text-zinc-400">{p.city}</span>
        <span className="text-zinc-500">→ {p.email}</span>
        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">{e.step === 0 ? "Premier contact" : `Relance ${e.step}`}</span>
        {typeof p.score === "number" && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700">Score {p.score}</span>}
        {e.status === "approuve" && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">Approuvé</span>}
      </div>
      <input name="subject" value={subject} onChange={(x) => setSubject(x.target.value)} className="input mb-2 font-medium" />
      <textarea name="body" value={body} onChange={(x) => setBody(x.target.value)} rows={7} className="input text-sm leading-relaxed" />
      {p.audit?.summary && <p className="mt-2 text-[11px] text-zinc-500">Audit : {p.audit.summary}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {e.status === "brouillon" && <SubmitButton formAction={emailAction} name="action" value="approve" className="btn-brand">{sendMode === "brevo" ? "Approuver l'envoi" : "Approuver"}</SubmitButton>}
        <SubmitButton formAction={emailAction} name="action" value="save" className="btn-ghost">Enregistrer</SubmitButton>
        <a href={gmailUrl} target="_blank" className="btn-ghost"><ExternalLink size={14} /> Ouvrir dans Gmail</a>
        <SubmitButton formAction={emailAction} name="action" value="sent_gmail" className="btn-ghost">Je l&apos;ai envoyé</SubmitButton>
        <SubmitButton formAction={emailAction} name="action" value="reject" className="btn-ghost text-red-600">Ne pas envoyer</SubmitButton>
      </div>
    </form>
  );
}
