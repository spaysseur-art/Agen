import Link from "next/link";
import { AgentIcon } from "./agent-icon";
import { AGENT_COLORS, AGENT_STATUS, type Agent } from "@/lib/types";
import { dateTimeFr } from "@/lib/format";

export function AgentLiveCard({ a, busy, lastLog, runs, errors }: { a: Agent; busy: boolean; lastLog?: string; runs: number; errors: number }) {
  const color = AGENT_COLORS[a.slug] ?? "#71717a";
  const on = a.status === "active";
  return (
    <Link href={`/agents/${a.slug}`} className={`group relative block overflow-hidden rounded-xl border bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md ${on ? "border-zinc-200" : "border-zinc-100 opacity-60 hover:opacity-100"}`}>
      <span className="absolute inset-x-0 top-0 h-1" style={{ background: on ? color : "#e4e4e7" }} />
      <div className="flex items-start gap-3">
        <div className="relative">
          <AgentIcon icon={a.icon} color={on ? color : "#a1a1aa"} size={17} />
          {busy && <span className="absolute -top-1 -right-1 flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: color }} /><span className="relative inline-flex h-3 w-3 rounded-full" style={{ background: color }} /></span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{a.name}</p>
          <p className="flex items-center gap-1.5 text-[11px] text-zinc-500">
            <span className={`h-1.5 w-1.5 rounded-full ${AGENT_STATUS[a.status].dot}`} />
            {busy ? "En train de travailler…" : AGENT_STATUS[a.status].label}
            {on && <span className="text-zinc-300">·</span>}{on && (a.mode === "autonome" ? "Autonome" : "Validation")}
          </p>
        </div>
      </div>
      <p className="mt-3 line-clamp-2 min-h-8 text-xs text-zinc-600">{lastLog ?? (on ? "En attente de travail" : "Pas encore activé")}</p>
      <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 text-[11px] text-zinc-400">
        <span>{runs} exéc. ce mois{errors ? <span className="text-red-500"> · {errors} err.</span> : ""}</span>
        <span>{a.last_run_at ? dateTimeFr(a.last_run_at) : "—"}</span>
      </div>
    </Link>
  );
}
