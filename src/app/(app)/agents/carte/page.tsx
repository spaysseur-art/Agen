import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { AGENT_COLORS, AGENT_STATUS, type Agent } from "@/lib/types";

// Positions (x, y) sur une grille 1000 x 560
const POS: Record<string, [number, number]> = {
  prospection: [110, 150], inbox: [330, 150], devis: [550, 150], verificateur: [550, 330], facturation: [770, 150],
  onboarding: [770, 330], projets: [890, 470], maintenance: [610, 470], monitoring: [370, 470],
  contenu: [110, 330], compta: [330, 330], superviseur: [890, 40],
};
const EDGES: [string, string, string][] = [
  ["prospection", "inbox", "réponses"], ["inbox", "devis", "demande"], ["devis", "verificateur", "contrôle"], ["verificateur", "devis", "corrections"],
  ["devis", "facturation", "signé"], ["facturation", "onboarding", "acompte payé"], ["onboarding", "projets", "contenus reçus"],
  ["projets", "maintenance", "livré"], ["maintenance", "monitoring", "sites suivis"], ["contenu", "prospection", "visibilité"], ["facturation", "compta", "CA"],
];

export default async function AgentsMap() {
  const db = await createClient();
  const since = new Date(Date.now() - 15 * 60000).toISOString();
  const [{ data: agents }, { data: recent }] = await Promise.all([
    db.from("agents").select("*"),
    db.from("agent_runs").select("agent_id, status").gte("started_at", since),
  ]);
  const bySlug = new Map((agents ?? []).map((a: Agent) => [a.slug, a]));
  const busy = new Set((recent ?? []).map((r: any) => r.agent_id));

  return (
    <>
      <PageHeader back={{ href: "/agents", label: "Agents" }} title="Carte des agents" subtitle="Qui travaille avec qui. Les agents actifs sont en couleur, ceux qui ont travaillé dans les 15 dernières minutes pulsent." />
      <div className="card overflow-x-auto p-4">
        <svg viewBox="0 0 1000 560" className="min-w-[760px]">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#a1a1aa" /></marker>
          </defs>
          {EDGES.map(([a, b, label], i) => {
            const [x1, y1] = POS[a]; const [x2, y2] = POS[b];
            const curve = a === "verificateur" && b === "devis" ? 40 : 0;
            const mx = (x1 + x2) / 2 + curve; const my = (y1 + y2) / 2;
            const active = bySlug.get(a)?.status === "active" && bySlug.get(b)?.status === "active";
            return (
              <g key={i}>
                <path d={`M${x1},${y1} Q${mx + (curve ? 30 : 0)},${my} ${x2},${y2}`} fill="none" stroke={active ? "#1f7a5c" : "#d4d4d8"} strokeWidth={active ? 2 : 1.5} strokeDasharray={active ? "" : "5 5"} markerEnd="url(#arrow)" />
                <text x={mx + (curve ? 34 : 0)} y={my - 6} textAnchor="middle" className="fill-zinc-400" fontSize="10">{label}</text>
              </g>
            );
          })}
          {Object.keys(POS).filter((s) => s !== "superviseur").map((s) => {
            const [x, y] = POS[s]; const [sx, sy] = POS.superviseur;
            return <line key={`sup-${s}`} x1={sx} y1={sy} x2={x} y2={y} stroke="#e4e4e7" strokeWidth={0.6} strokeDasharray="2 4" />;
          })}
          {Object.entries(POS).map(([slug, [x, y]]) => {
            const a = bySlug.get(slug); if (!a) return null;
            const color = AGENT_COLORS[slug] ?? "#71717a"; const on = a.status === "active";
            return (
              <Link key={slug} href={`/agents/${slug}`}>
                <g className="cursor-pointer">
                  {busy.has(a.id) && <circle cx={x} cy={y} r={44} fill={color} opacity={0.15}><animate attributeName="r" values="36;50;36" dur="2s" repeatCount="indefinite" /></circle>}
                  <rect x={x - 70} y={y - 30} width={140} height={60} rx={14} fill="white" stroke={on ? color : "#e4e4e7"} strokeWidth={on ? 2 : 1} />
                  <circle cx={x - 50} cy={y} r={11} fill={on ? color : "#e4e4e7"} />
                  <text x={x - 32} y={y - 3} fontSize="12.5" fontWeight="600" className={on ? "fill-zinc-900" : "fill-zinc-400"}>{a.name.length > 14 ? `${a.name.slice(0, 13)}…` : a.name}</text>
                  <text x={x - 32} y={y + 13} fontSize="10" className="fill-zinc-400">{AGENT_STATUS[a.status].label}{on ? ` · ${a.mode === "autonome" ? "autonome" : "validation"}` : ""}</text>
                </g>
              </Link>
            );
          })}
        </svg>
      </div>
    </>
  );
}
