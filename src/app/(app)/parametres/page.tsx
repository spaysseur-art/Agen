import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { saveSettings, saveCatalogItem } from "@/app/actions/settings";
import { saveApiKey, saveSendingSettings } from "@/app/actions/prospection";

const F = ({ name, label, value, type = "text", wide = false }: { name: string; label: string; value: unknown; type?: string; wide?: boolean }) => (
  <div className={wide ? "sm:col-span-2" : ""}>
    <label className="label">{label}</label>
    <input name={name} type={type} defaultValue={(value as string) ?? ""} className="input" />
  </div>
);

export default async function SettingsPage() {
  const db = await createClient();
  const [{ data: s }, { data: catalog }, { data: keys }] = await Promise.all([
    db.from("business_settings").select("*").eq("id", 1).single(),
    db.from("catalog_items").select("*").order("position"),
    db.from("api_keys").select("name, value, updated_at"),
  ]);
  const key = (n: string) => (keys ?? []).find((k: any) => k.name === n);
  const mask = (v?: string) => (v ? `${v.slice(0, 7)}••••••••${v.slice(-4)}` : null);

  return (
    <>
      <PageHeader title="Paramètres" subtitle="Tes informations légales, tes conditions et ta grille de prix — utilisées par les agents et sur les devis." />
      <div className="space-y-6">
        <Card title="🔑 Clés API">
          <p className="mb-4 text-xs text-zinc-500">Colle tes clés ici : elles sont stockées dans ta base Supabase, lisibles uniquement par ton compte. Laisse le champ vide et enregistre pour supprimer une clé.</p>
          <div className="space-y-4">
            {[
              { n: "ANTHROPIC_API_KEY", l: "Clé Claude (Anthropic)", h: "console.anthropic.com → API Keys → Create Key. Indispensable pour faire travailler les agents." },
              { n: "BREVO_API_KEY", l: "Clé Brevo", h: "brevo.com → Paramètres → SMTP & API → Clés API. Pour l'envoi automatique des emails de prospection." },
            ].map(({ n, l, h }) => (
              <form key={n} action={saveApiKey} className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
                <input type="hidden" name="name" value={n} />
                <div>
                  <label className="label">{l} {key(n) ? <span className="ml-1 rounded bg-emerald-50 px-1.5 text-emerald-700">enregistrée : {mask(key(n)?.value)}</span> : <span className="ml-1 rounded bg-amber-50 px-1.5 text-amber-800">manquante</span>}</label>
                  <input name="value" type="password" autoComplete="off" className="input font-mono" placeholder={key(n) ? "Coller une nouvelle clé pour la remplacer" : "Coller la clé ici"} />
                  <p className="mt-1 text-[11px] text-zinc-400">{h}</p>
                </div>
                <SubmitButton className="btn-brand">Enregistrer</SubmitButton>
              </form>
            ))}
          </div>
        </Card>

        <Card title="✉️ Envoi des emails de prospection">
          <form action={saveSendingSettings} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Mode d&apos;envoi</label>
              <select name="send_mode" defaultValue={s?.send_mode ?? "brevo"} className="input">
                <option value="brevo">Brevo — l&apos;agent envoie automatiquement</option>
                <option value="gmail_manuel">Gmail — j&apos;envoie moi-même avec le bouton « Ouvrir dans Gmail »</option>
              </select>
            </div>
            <div><label className="label">Nom d&apos;expéditeur</label><input name="sender_name" defaultValue={s?.sender_name ?? ""} className="input" /></div>
            <div><label className="label">Email d&apos;expéditeur (validé dans Brevo)</label><input name="sender_email" type="email" defaultValue={s?.sender_email ?? ""} className="input" /></div>
            <div><label className="label">Adresse de réponse</label><input name="reply_to_email" type="email" defaultValue={s?.reply_to_email ?? ""} className="input" /></div>
            <div className="sm:col-span-2 rounded-md bg-amber-50 p-3 text-xs text-amber-900">Avec une adresse Gmail comme expéditeur, beaucoup d&apos;emails envoyés par Brevo arriveront en spam. Pour de vrais envois, utilise une adresse sur ton propre domaine, authentifiée dans Brevo.</div>
            <div className="sm:col-span-2"><SubmitButton pending="Enregistrement…">Enregistrer</SubmitButton></div>
          </form>
        </Card>

        <Card title="Entreprise & mentions légales">
          <form action={saveSettings} className="grid gap-4 sm:grid-cols-2">
            <F name="trade_name" label="Nom affiché" value={s?.trade_name} />
            <F name="owner_name" label="Nom légal (EI)" value={s?.owner_name} />
            <F name="tagline" label="Activité" value={s?.tagline} />
            <F name="brand_initials" label="Initiales (logo)" value={s?.brand_initials} />
            <F name="address" label="Adresse" value={s?.address} wide />
            <F name="siret" label="SIRET" value={s?.siret} />
            <F name="email" label="Email" value={s?.email} />
            <F name="phone" label="Téléphone" value={s?.phone} />
            <F name="website" label="Site web" value={s?.website} />
            <F name="iban" label="IBAN (factures)" value={s?.iban} wide />
            <F name="vat_mention" label="Mention TVA" value={s?.vat_mention} wide />
            <F name="deposit_pct" label="Acompte (%)" value={s?.deposit_pct} type="number" />
            <F name="quote_validity_days" label="Validité des devis (jours)" value={s?.quote_validity_days} type="number" />
            <F name="payment_terms" label="Conditions de paiement" value={s?.payment_terms} wide />
            <F name="late_penalty_text" label="Pénalités de retard" value={s?.late_penalty_text} wide />
            <F name="default_delivery_text" label="Délai par défaut" value={s?.default_delivery_text} wide />
            <F name="default_notes" label="« À savoir » par défaut" value={s?.default_notes} wide />
            <F name="brand_color" label="Couleur principale" value={s?.brand_color} type="color" />
            <F name="brand_dark" label="Couleur foncée" value={s?.brand_dark} type="color" />
            <div className="sm:col-span-2"><SubmitButton pending="Enregistrement…">Enregistrer</SubmitButton></div>
          </form>
        </Card>

        <Card title="Grille de prix (catalogue)">
          <div className="space-y-2">
            <div className="hidden grid-cols-[1fr_2fr_100px_100px_60px_90px] gap-2 px-1 text-xs text-zinc-500 md:grid">
              <span>Nom</span><span>Description</span><span>Prix (€)</span><span>Prix max</span><span>Actif</span><span />
            </div>
            {(catalog ?? []).map((c: any) => (
              <form key={c.id} action={saveCatalogItem} className="grid items-center gap-2 md:grid-cols-[1fr_2fr_100px_100px_60px_90px]">
                <input type="hidden" name="id" value={c.id} />
                <div><input name="name" defaultValue={c.name} className="input" /><p className="mt-0.5 text-[11px] text-zinc-400">{c.code} · par {c.unit}</p></div>
                <input name="description" defaultValue={c.description ?? ""} className="input" />
                <input name="unit_price" type="number" step="0.01" defaultValue={c.unit_price} className="input" />
                <input name="price_max" type="number" step="0.01" defaultValue={c.price_max ?? ""} className="input" placeholder="—" />
                <input name="active" type="checkbox" defaultChecked={c.active} className="h-4 w-4" />
                <SubmitButton className="btn-ghost">OK</SubmitButton>
              </form>
            ))}
            <form action={saveCatalogItem} className="mt-4 grid items-end gap-2 border-t border-zinc-100 pt-4 md:grid-cols-[1fr_2fr_120px_110px_100px_90px]">
              <div><label className="label">Nouvel élément</label><input name="name" required className="input" /></div>
              <div><label className="label">Description</label><input name="description" className="input" /></div>
              <div><label className="label">Type</label><select name="kind" className="input"><option value="option">Option</option><option value="forfait">Forfait</option><option value="abonnement">Abonnement</option></select></div>
              <div><label className="label">Unité</label><select name="unit" className="input"><option>forfait</option><option>page</option><option>jour</option><option>mois</option><option>unité</option></select></div>
              <div><label className="label">Prix (€)</label><input name="unit_price" type="number" step="0.01" required className="input" /></div>
              <input type="hidden" name="active" value="on" />
              <SubmitButton className="btn-brand">Ajouter</SubmitButton>
            </form>
          </div>
        </Card>
      </div>
    </>
  );
}
