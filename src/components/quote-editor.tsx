"use client";
import { useState } from "react";
import { saveQuote } from "@/app/actions/devis";
import { SubmitButton } from "./submit-button";
import { eur } from "@/lib/format";

type Line = { label: string; description: string; quantity: number; unit: string; unit_price: number; discount_pct: number };
type Opt = { label: string; price: number };

export function QuoteEditor(props: { id: string; title: string; delivery: string; notes: string; days: number | null; lines: Line[]; excluded: Opt[] }) {
  const [lines, setLines] = useState<Line[]>(props.lines);
  const [opts, setOpts] = useState<Opt[]>(props.excluded);
  const upd = (i: number, k: keyof Line, v: string) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: ["quantity", "unit_price", "discount_pct"].includes(k) ? Number(v) : v } : l)));
  const move = (i: number, d: number) => setLines((ls) => { const c = [...ls]; const [x] = c.splice(i, 1); c.splice(Math.max(0, Math.min(c.length, i + d)), 0, x); return c; });
  const total = lines.reduce((t, l) => t + l.quantity * l.unit_price * (1 - l.discount_pct / 100), 0);

  return (
    <form action={saveQuote} className="space-y-4">
      <input type="hidden" name="id" value={props.id} />
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      <input type="hidden" name="excluded_options" value={JSON.stringify(opts)} />
      <div><label className="label">Objet</label><input name="title" defaultValue={props.title} className="input" /></div>

      <div className="space-y-3">
        {lines.map((l, i) => (
          <div key={i} className="rounded-lg border border-zinc-200 p-3">
            <div className="flex gap-2">
              <span className="pt-2 text-sm font-semibold text-brand">{String(i + 1).padStart(2, "0")}</span>
              <input value={l.label} onChange={(e) => upd(i, "label", e.target.value)} className="input font-medium" placeholder="Prestation" />
              <button type="button" onClick={() => move(i, -1)} className="btn-ghost px-2">↑</button>
              <button type="button" onClick={() => move(i, 1)} className="btn-ghost px-2">↓</button>
              <button type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="btn-ghost px-2 text-red-600">✕</button>
            </div>
            <textarea value={l.description} onChange={(e) => upd(i, "description", e.target.value)} rows={2} className="input mt-2 text-xs" placeholder="Ce qui est livré…" />
            <div className="mt-2 grid grid-cols-4 gap-2">
              <div><label className="label">Qté</label><input type="number" step="0.5" value={l.quantity} onChange={(e) => upd(i, "quantity", e.target.value)} className="input" /></div>
              <div><label className="label">Unité</label><select value={l.unit} onChange={(e) => upd(i, "unit", e.target.value)} className="input">{["forfait", "page", "jour", "mois", "unité"].map((u) => <option key={u}>{u}</option>)}</select></div>
              <div><label className="label">Prix unitaire (€)</label><input type="number" step="0.01" value={l.unit_price} onChange={(e) => upd(i, "unit_price", e.target.value)} className="input" /></div>
              <div><label className="label">Remise (%)</label><input type="number" value={l.discount_pct} onChange={(e) => upd(i, "discount_pct", e.target.value)} className="input" /></div>
            </div>
          </div>
        ))}
        <button type="button" onClick={() => setLines((ls) => [...ls, { label: "", description: "", quantity: 1, unit: "forfait", unit_price: 0, discount_pct: 0 }])} className="btn-ghost">+ Ajouter une prestation</button>
        <p className="text-right text-sm">Total HT : <strong>{eur(total, 2)}</strong></p>
      </div>

      <div>
        <label className="label">Options non incluses</label>
        {opts.map((o, i) => (
          <div key={i} className="mb-2 flex gap-2">
            <input value={o.label} onChange={(e) => setOpts((os) => os.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} className="input" />
            <input type="number" value={o.price} onChange={(e) => setOpts((os) => os.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)))} className="input w-32" />
            <button type="button" onClick={() => setOpts((os) => os.filter((_, j) => j !== i))} className="btn-ghost px-2 text-red-600">✕</button>
          </div>
        ))}
        <button type="button" onClick={() => setOpts((os) => [...os, { label: "", price: 0 }])} className="btn-ghost text-xs">+ Option</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
        <div><label className="label">Délai</label><input name="delivery_text" defaultValue={props.delivery} className="input" /></div>
        <div><label className="label">Jours estimés</label><input name="estimated_days" type="number" step="0.5" defaultValue={props.days ?? ""} className="input" /></div>
      </div>
      <div><label className="label">Notes internes (non imprimées)</label><textarea name="notes" defaultValue={props.notes} rows={3} className="input text-xs" /></div>
      <div className="flex gap-2">
        <SubmitButton name="then" value="verify" className="btn-brand" pending="Enregistrement et vérification…">Enregistrer et revérifier</SubmitButton>
        <SubmitButton className="btn-ghost" pending="…">Enregistrer en brouillon</SubmitButton>
      </div>
    </form>
  );
}
