import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ProspectionRunner } from "@/components/prospection-runner";
import { EmailCard } from "@/components/email-card";
import { CsvImport } from "@/components/csv-import";
import { Funnel } from "@/components/charts";
import { saveCampaign, addProspect, approveAllDrafts } from "@/app/actions/prospection";
import { gmailComposeUrl } from "@/lib/prospection/brevo";
import { PROSPECT_STATUS } from "@/lib/types";
import { dateTimeFr } from "@/lib/format";

export const maxDuration = 300;

const TABS = [["base", "Base prospects"], ["emails", "Emails"], ["campagnes", "Campagnes"], ["ajouter", "Ajouter / importer"]] as const;
const DEPTS = [["22", "Côtes-d'Armor"], ["29", "Finistère"], ["35", "Ille-et-Vilaine"], ["56", "Morbihan"]];

export default async function ProspectsPage({ searchParams }: { searchParams: Promise<{ vue?: string; statut?: string; q?: string }> }) {
  const sp = await searchParams;
  const vue = sp.vue ?? "base";
  const db = await createClient();
  const [{ data: campaigns }, { data: counts }, { data: settings }] = await Promise.all([
    db.from("campaigns").select("*").order("created_at"),
    db.from("prospects").select("status"),
    db.from("business_settings").select("send_mode").eq("id", 1).single(),
  ]);
  const c = (...s: string[]) => (counts ?? []).filter((p: any) => s.includes(p.status)).length;
  const total = counts?.length ?? 0;

  return (
    <>
      <PageHeader title="Prospection" subtitle="L'agent trouve, audite, qualifie et contacte des entreprises bretonnes. Tout est enregistré ici."
        actions={<Link href="/pipeline" className="btn-ghost">Voir le pipeline</Link>} />

      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_320px]">
        <ProspectionRunner campaigns={(campaigns ?? []).filter((x: any) => x.active).map((x: any) => ({ id: x.id, name: x.name }))} />
        <Card title="Entonnoir">
          <Funnel steps={[
            { label: "Trouvés", value: total, color: "#a1a1aa" },
            { label: "Qualifiés", value: c("qualifie", "a_contacter", "contacte", "relance", "repondu", "rdv", "devis", "gagne"), color: "#0ea5e9" },
            { label: "Contactés", value: c("contacte", "relance", "repondu", "rdv", "devis", "gagne"), color: "#6366f1" },
            { label: "Réponses", value: c("repondu", "rdv", "devis", "gagne"), color: "#f59e0b" },
            { label: "Signés", value: c("gagne"), color: "#1f7a5c" },
          ]} />
        </Card>
      </div>

      <div className="mb-4 flex gap-1 border-b border-zinc-200">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/prospects?vue=${k}`} className={`-mb-px border-b-2 px-4 py-2 text-sm ${vue === k ? "border-violet-600 font-medium text-ink" : "border-transparent text-zinc-500 hover:text-ink"}`}>{l}</Link>
        ))}
      </div>

      {vue === "base" && <BaseView statut={sp.statut} q={sp.q} />}
      {vue === "emails" && <EmailsView sendMode={settings?.send_mode ?? "brevo"} />}
      {vue === "campagnes" && <CampaignsView campaigns={campaigns ?? []} />}
      {vue === "ajouter" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Ajouter un prospect">
            <form action={addProspect} className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className="label">Entreprise *</label><input name="company" required className="input" /></div>
              <div><label className="label">Contact</label><input name="contact_name" className="input" /></div>
              <div><label className="label">Activité</label><input name="activity" className="input" /></div>
              <div><label className="label">Email</label><input name="email" type="email" className="input" /></div>
              <div><label className="label">Téléphone</label><input name="phone" className="input" /></div>
              <div><label className="label">Site web</label><input name="website" className="input" /></div>
              <div><label className="label">Ville</label><input name="city" className="input" /></div>
              <div className="sm:col-span-2"><label className="label">Notes</label><textarea name="notes" rows={2} className="input" /></div>
              <div className="sm:col-span-2"><SubmitButton className="btn-brand">Ajouter</SubmitButton></div>
            </form>
          </Card>
          <Card title="Importer un fichier CSV"><CsvImport /></Card>
        </div>
      )}
    </>
  );
}

async function BaseView({ statut, q }: { statut?: string; q?: string }) {
  const db = await createClient();
  let query = db.from("prospects").select("id, company, city, activity, naf, email, phone, website, has_website, status, score, score_reason, source, last_contact_at, updated_at").order("score", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(200);
  if (statut) query = query.eq("status", statut);
  if (q) query = query.or(`company.ilike.%${q}%,city.ilike.%${q}%,email.ilike.%${q}%`);
  const { data: list } = await query;
  return (
    <>
      <form className="mb-3 flex flex-wrap gap-2">
        <input type="hidden" name="vue" value="base" />
        <input name="q" defaultValue={q} placeholder="Rechercher (nom, ville, email)…" className="input max-w-xs" />
        <select name="statut" defaultValue={statut ?? ""} className="input w-auto">
          <option value="">Tous les statuts</option>
          {Object.entries(PROSPECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <button className="btn-ghost">Filtrer</button>
      </form>
      <div className="card overflow-x-auto">
        {list?.length ? (
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
              <tr><th className="px-4 py-2 font-medium">Entreprise</th><th className="px-4 py-2 font-medium">Score</th><th className="px-4 py-2 font-medium">Site</th><th className="px-4 py-2 font-medium">Contact</th><th className="px-4 py-2 font-medium">Statut</th><th className="px-4 py-2 font-medium">Dernier contact</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {list.map((p: any) => (
                <tr key={p.id} className="hover:bg-zinc-50/60">
                  <td className="px-4 py-2.5"><Link href={`/prospects/${p.id}`} className="font-medium text-ink hover:underline">{p.company}</Link><p className="text-xs text-zinc-500">{[p.city, p.activity ?? p.naf].filter(Boolean).join(" · ")}</p></td>
                  <td className="px-4 py-2.5">{typeof p.score === "number" ? (
                    <div className="flex items-center gap-2" title={p.score_reason ?? ""}><div className="h-1.5 w-14 rounded bg-zinc-100"><div className="h-1.5 rounded" style={{ width: `${p.score}%`, background: p.score >= 70 ? "#1f7a5c" : p.score >= 40 ? "#f59e0b" : "#a1a1aa" }} /></div><span className="text-xs">{p.score}</span></div>
                  ) : <span className="text-xs text-zinc-300">—</span>}</td>
                  <td className="px-4 py-2.5 text-xs">{p.has_website === false ? <span className="text-amber-700">Aucun site</span> : p.website ? <a href={p.website.startsWith("http") ? p.website : `https://${p.website}`} target="_blank" className="text-zinc-500 hover:underline">{p.website.replace(/^https?:\/\/(www\.)?/, "").slice(0, 28)}</a> : "—"}</td>
                  <td className="px-4 py-2.5 text-xs text-zinc-600">{p.email ?? <span className="text-zinc-300">pas d&apos;email</span>}{p.phone && <p className="text-zinc-400">{p.phone}</p>}</td>
                  <td className="px-4 py-2.5"><Badge className={PROSPECT_STATUS[p.status]?.cls}>{PROSPECT_STATUS[p.status]?.label}</Badge></td>
                  <td className="px-4 py-2.5 text-xs text-zinc-400">{dateTimeFr(p.last_contact_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty>Aucun prospect. Lance l&apos;agent ci-dessus ou ajoute-en à la main.</Empty>}
      </div>
    </>
  );
}

async function EmailsView({ sendMode }: { sendMode: string }) {
  const db = await createClient();
  const [{ data: pending }, { data: sent }] = await Promise.all([
    db.from("prospect_emails").select("*, prospects(id, company, city, email, score, audit)").in("status", ["brouillon", "approuve"]).order("created_at"),
    db.from("prospect_emails").select("id, subject, status, step, sent_at, sent_via, error, created_at, prospects(id, company, email)").in("status", ["envoye", "echec"]).order("created_at", { ascending: false }).limit(50),
  ]);
  const drafts = (pending ?? []).filter((e: any) => e.status === "brouillon").length;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-zinc-50 px-4 py-3 text-sm">
        <span>{pending?.length ?? 0} email(s) en attente · mode d&apos;envoi : <strong>{sendMode === "brevo" ? "Brevo (automatique)" : "Gmail (manuel)"}</strong></span>
        {drafts > 0 && <form action={approveAllDrafts}><SubmitButton className="btn-brand">Tout approuver ({drafts})</SubmitButton></form>}
      </div>
      {pending?.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {pending.map((e: any) => <EmailCard key={e.id} e={e} sendMode={sendMode} gmailUrl={gmailComposeUrl(e.prospects?.email ?? "", e.subject, e.body)} />)}
        </div>
      ) : <div className="card"><Empty>Aucun email en attente. Lance l&apos;étape « Rédiger ».</Empty></div>}
      <Card title="Historique des envois">
        {sent?.length ? (
          <ul className="divide-y divide-zinc-100 text-sm">
            {sent.map((e: any) => (
              <li key={e.id} className="flex items-center gap-3 py-2">
                <Badge className={e.status === "envoye" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}>{e.status === "envoye" ? `Envoyé${e.sent_via === "gmail" ? " (Gmail)" : ""}` : "Échec"}</Badge>
                <Link href={`/prospects/${e.prospects?.id}`} className="font-medium text-ink hover:underline">{e.prospects?.company}</Link>
                <span className="flex-1 truncate text-zinc-500">{e.subject}{e.error && <span className="text-red-600"> — {e.error}</span>}</span>
                <span className="text-xs text-zinc-400">{dateTimeFr(e.sent_at ?? e.created_at)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>Aucun envoi</Empty>}
      </Card>
    </div>
  );
}

function CampaignsView({ campaigns }: { campaigns: any[] }) {
  const form = (c?: any) => (
    <form action={saveCampaign} className="grid gap-3 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div><label className="label">Nom</label><input name="name" defaultValue={c?.name ?? ""} required className="input" /></div>
      <div><label className="label">Segment</label><input name="segment" defaultValue={c?.segment ?? ""} className="input" placeholder="Commerces locaux, PME…" /></div>
      <div className="sm:col-span-2">
        <label className="label">Départements</label>
        <div className="flex flex-wrap gap-3 text-sm">{DEPTS.map(([v, l]) => <label key={v} className="flex items-center gap-1.5"><input type="checkbox" name="departments" value={v} defaultChecked={c ? c.departments.includes(v) : true} /> {l} ({v})</label>)}</div>
      </div>
      <div className="sm:col-span-2"><label className="label">Secteurs (séparés par des virgules)</label><input name="sectors" defaultValue={c?.sectors?.join(", ") ?? ""} className="input" placeholder="restaurant, boulangerie, coiffeur, plombier, hotel" /></div>
      <div><label className="label">Codes NAF (optionnel)</label><input name="naf_codes" defaultValue={c?.naf_codes?.join(", ") ?? ""} className="input" placeholder="56.10A, 10.71C" /></div>
      <div>
        <label className="label">Sources</label>
        <div className="flex gap-3 pt-2 text-sm">
          <label className="flex items-center gap-1.5"><input type="checkbox" name="sources" value="sirene" defaultChecked={c ? c.sources.includes("sirene") : true} /> Annuaire officiel</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" name="sources" value="osm" defaultChecked={c ? c.sources.includes("osm") : true} /> OpenStreetMap</label>
        </div>
      </div>
      <div className="sm:col-span-2"><label className="label">Offre / angle d&apos;approche</label><textarea name="pitch" rows={2} defaultValue={c?.pitch ?? ""} className="input" /></div>
      <div><label className="label">Nouveaux contacts / jour</label><input name="daily_limit" type="number" min={1} max={50} defaultValue={c?.daily_limit ?? 10} className="input" /></div>
      <div><label className="label">Nombre de relances</label><input name="followups" type="number" min={0} max={3} defaultValue={c?.followups ?? 2} className="input" /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={c?.active ?? true} /> Campagne active</label>
      <div className="sm:col-span-2"><SubmitButton className="btn-brand">{c ? "Enregistrer" : "Créer la campagne"}</SubmitButton></div>
    </form>
  );
  return (
    <div className="space-y-6">
      {campaigns.map((c) => <Card key={c.id} title={c.name}>{form(c)}</Card>)}
      <Card title="Nouvelle campagne">{form()}</Card>
    </div>
  );
}
