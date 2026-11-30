"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Globe, Gauge, PenLine, Send, Check, X, Loader2, Play } from "lucide-react";
import { runProspectionStep } from "@/app/actions/prospection";

const STEPS = [
  { key: "collect", label: "Trouver", desc: "Annuaire officiel + OpenStreetMap", icon: Search },
  { key: "enrich", label: "Auditer", desc: "Sites web, emails, téléphones", icon: Globe },
  { key: "qualify", label: "Qualifier", desc: "Score 0-100 par l'agent", icon: Gauge },
  { key: "draft", label: "Rédiger", desc: "Emails personnalisés + relances", icon: PenLine },
  { key: "send", label: "Envoyer", desc: "Emails approuvés (10/jour max)", icon: Send },
] as const;

type S = { state: "idle" | "run" | "ok" | "err"; msg?: string };

export function ProspectionRunner({ campaigns }: { campaigns: { id: string; name: string }[] }) {
  const router = useRouter();
  const [campaign, setCampaign] = useState(campaigns[0]?.id ?? "");
  const [status, setStatus] = useState<Record<string, S>>({});
  const [busy, setBusy] = useState(false);

  async function run(keys: string[]) {
    setBusy(true);
    for (const k of keys) {
      setStatus((s) => ({ ...s, [k]: { state: "run" } }));
      const r = await runProspectionStep(k, campaign);
      setStatus((s) => ({ ...s, [k]: { state: r.ok ? "ok" : "err", msg: r.message } }));
      router.refresh();
      if (!r.ok && k !== "send") break;
    }
    setBusy(false);
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-zinc-100 bg-gradient-to-r from-violet-50 to-white px-5 py-4">
        <div className="flex-1">
          <p className="font-semibold text-ink">Lancer l&apos;agent Prospection</p>
          <p className="text-xs text-zinc-500">Il enchaîne les 5 étapes. Tu peux aussi lancer une étape seule.</p>
        </div>
        <select value={campaign} onChange={(e) => setCampaign(e.target.value)} className="input w-auto">
          {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button onClick={() => run(STEPS.map((s) => s.key))} disabled={busy || !campaign} className="btn bg-violet-600 text-white hover:bg-violet-700">
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} {busy ? "En cours…" : "Tout lancer"}
        </button>
      </div>
      <div className="grid grid-cols-1 divide-y divide-zinc-100 sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        {STEPS.map(({ key, label, desc, icon: Icon }, i) => {
          const st = status[key]?.state ?? "idle";
          return (
            <button key={key} disabled={busy} onClick={() => run([key])} className="group relative p-4 text-left transition hover:bg-zinc-50 disabled:cursor-wait">
              <div className="flex items-center gap-2">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition ${
                  st === "run" ? "bg-violet-600 text-white" : st === "ok" ? "bg-emerald-500 text-white" : st === "err" ? "bg-red-500 text-white" : "bg-zinc-100 text-zinc-500 group-hover:bg-violet-100 group-hover:text-violet-700"}`}>
                  {st === "run" ? <Loader2 size={15} className="animate-spin" /> : st === "ok" ? <Check size={15} /> : st === "err" ? <X size={15} /> : <Icon size={15} />}
                </span>
                <span className="text-sm font-medium text-ink">{i + 1}. {label}</span>
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-500">{desc}</p>
              {status[key]?.msg && <p className={`mt-1.5 text-[11px] ${st === "err" ? "text-red-600" : "text-emerald-700"}`}>{status[key]!.msg}</p>}
              {st === "run" && <span className="absolute inset-x-0 bottom-0 h-0.5 animate-pulse bg-violet-500" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
