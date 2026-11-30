import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CheckIcon, Empty, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { updateProspect, setProspectStatusForm, convertToClient } from "@/app/actions/prospection";
import { PROSPECT_STATUS } from "@/lib/types";
import { dateTimeFr } from "@/lib/format";

export default async function ProspectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const { data: p } = await db.from("prospects").select("*, campaigns(name)").eq("id", id).single();
  if (!p) notFound();
  const [{ data: emails }, { data: events }] = await Promise.all([
    db.from("prospect_emails").select("*").eq("prospect_id", id).order("created_at"),
    db.from("prospect_events").select("*").eq("prospect_id", id).order("created_at", { ascending: false }),
  ]);
  const a = p.audit ?? {};
  const F = ({ n, l, v }: { n: string; l: string; v: unknown }) => <div><label className="label">{l}</label><input name={n} defaultValue={(v as string) ?? ""} className="input" /></div>;

  return (
    <>
      <PageHeader back={{ href: "/prospects", label: "Prospection" }}
        title={<span className="flex items-center gap-3">{p.company}<Badge className={PROSPECT_STATUS[p.status]?.cls}>{PROSPECT_STATUS[p.status]?.label}</Badge></span>}
        subtitle={[p.activity ?? p.naf, p.city, p.campaigns?.name && `Campagne : ${p.campaigns.name}`].filter(Boolean).join(" · ")}
        actions={<>
          <form action={setProspectStatusForm} className="flex gap-2">
            <input type="hidden" name="id" value={id} />
            <select name="status" defaultValue={p.status} className="input w-auto">{Object.entries(PROSPECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
            <SubmitButton className="btn-ghost">Changer</SubmitButton>
          </form>
          <form action={convertToClient}><input type="hidden" name="id" value={id} /><SubmitButton className="btn-brand">Créer un devis</SubmitButton></form>
        </>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Fiche">
            <form action={updateProspect} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={id} />
              <F n="company" l="Entreprise" v={p.company} /><F n="contact_name" l="Contact" v={p.contact_name} />
              <F n="contact_role" l="Fonction" v={p.contact_role} /><F n="email" l="Email" v={p.email} />
              <F n="phone" l="Téléphone" v={p.phone} /><F n="website" l="Site web" v={p.website} />
              <F n="address" l="Adresse" v={p.address} /><F n="city" l="Ville" v={p.city} />
              <div className="sm:col-span-2"><label className="label">Notes</label><textarea name="notes" rows={2} defaultValue={p.notes ?? ""} className="input" /></div>
              <div className="sm:col-span-2"><label className="label">Ajouter à l&apos;historique (appel, réponse…)</label><input name="new_note" className="input" placeholder="Ex. : appelé, rappeler jeudi" /></div>
              <div className="sm:col-span-2"><SubmitButton>Enregistrer</SubmitButton></div>
            </form>
            <p className="mt-3 text-[11px] text-zinc-400">SIRET {p.siret ?? "—"} · Source : {p.source} · Ajouté le {dateTimeFr(p.created_at)}</p>
          </Card>

          <Card title="Emails">
            {emails?.length ? emails.map((e: any) => (
              <div key={e.id} className="mb-3 rounded-lg border border-zinc-100 p-3">
                <div className="mb-1 flex items-center gap-2 text-xs"><Badge className="bg-zinc-100 text-zinc-600">{e.step === 0 ? "Premier contact" : `Relance ${e.step}`}</Badge><span className="text-zinc-500">{e.status}</span><span className="ml-auto text-zinc-400">{dateTimeFr(e.sent_at ?? e.created_at)}</span></div>
                <p className="text-sm font-medium text-ink">{e.subject}</p>
                <p className="mt-1 whitespace-pre-wrap text-xs text-zinc-600">{e.body}</p>
              </div>
            )) : <Empty>Aucun email</Empty>}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Qualification">
            {typeof p.score === "number" ? (
              <>
                <div className="flex items-end gap-2"><span className="text-3xl font-semibold text-ink">{p.score}</span><span className="mb-1 text-sm text-zinc-400">/ 100</span></div>
                <div className="mt-2 h-2 rounded bg-zinc-100"><div className="h-2 rounded" style={{ width: `${p.score}%`, background: p.score >= 70 ? "#1f7a5c" : p.score >= 40 ? "#f59e0b" : "#a1a1aa" }} /></div>
                <p className="mt-2 text-xs text-zinc-600">{p.score_reason}</p>
              </>
            ) : <Empty>Pas encore qualifié</Empty>}
          </Card>
          <Card title="Audit du site">
            {p.audit ? (
              <div className="space-y-1.5 text-xs">
                {a.url && <a href={a.url} target="_blank" className="block truncate text-zinc-500 hover:underline">{a.url}</a>}
                {a.reachable === false && !a.url ? <p className="text-amber-700">Aucun site web — cible idéale pour un site vitrine.</p> : <>
                  <p><CheckIcon status={a.https ? "ok" : "error"} /> HTTPS</p>
                  <p><CheckIcon status={a.has_viewport ? "ok" : "error"} /> Adapté mobile</p>
                  <p><CheckIcon status={(a.load_ms ?? 0) < 4000 ? "ok" : "warning"} /> Chargement {a.load_ms ? `${(a.load_ms / 1000).toFixed(1)} s` : "—"}</p>
                  <p><CheckIcon status={a.description ? "ok" : "warning"} /> Description Google</p>
                  {a.generator && <p className="text-zinc-500">Technologie : {a.generator}</p>}
                  {a.copyright_year && <p className="text-zinc-500">Dernière mise à jour visible : {a.copyright_year}</p>}
                </>}
                {a.emails?.length > 0 && <p className="text-zinc-500">Emails trouvés : {a.emails.join(", ")}</p>}
              </div>
            ) : <Empty>Pas encore audité</Empty>}
          </Card>
          <Card title="Historique">
            <ol className="relative space-y-3 border-l border-zinc-200 pl-4">
              {(events ?? []).map((ev: any) => (
                <li key={ev.id} className="text-xs"><span className="absolute -left-1 mt-1 h-2 w-2 rounded-full bg-violet-400" /><p className="text-zinc-800">{ev.message}</p><p className="text-zinc-400">{dateTimeFr(ev.created_at)}</p></li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
