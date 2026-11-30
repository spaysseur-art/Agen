"use client";
import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import { setProspectStatus } from "@/app/actions/prospection";
import { eur } from "@/lib/format";

export type Card = { id: string; title: string; sub?: string; status: string; score?: number | null; amount?: number; kind: "prospect" | "quote"; href: string };
const COLS = [
  { key: "trouves", label: "Trouvés", color: "#a1a1aa", statuses: ["nouveau", "qualifie", "a_contacter"], drop: "qualifie" },
  { key: "contactes", label: "Contactés", color: "#6366f1", statuses: ["contacte", "relance"], drop: "contacte" },
  { key: "discussion", label: "En discussion", color: "#f59e0b", statuses: ["repondu", "rdv"], drop: "repondu" },
  { key: "devis", label: "Devis", color: "#0ea5e9", statuses: ["devis", "q:verified", "q:sent", "q:draft", "q:to_verify", "q:needs_fix"], drop: "devis" },
  { key: "signes", label: "Signés", color: "#1f7a5c", statuses: ["gagne", "q:accepted"], drop: "gagne" },
];

export function Kanban({ cards }: { cards: Card[] }) {
  const [, start] = useTransition();
  const [items, move] = useOptimistic(cards, (state, a: { id: string; status: string }) => state.map((c) => (c.id === a.id ? { ...c, status: a.status } : c)));
  const colOf = (c: Card) => COLS.find((col) => col.statuses.includes(c.kind === "quote" ? `q:${c.status}` : c.status));

  return (
    <div className="grid min-h-[60vh] gap-3 overflow-x-auto pb-4" style={{ gridTemplateColumns: `repeat(${COLS.length}, minmax(220px, 1fr))` }}>
      {COLS.map((col) => {
        const list = items.filter((c) => colOf(c)?.key === col.key);
        const total = list.reduce((t, c) => t + (c.amount ?? 0), 0);
        return (
          <div key={col.key} className="flex flex-col rounded-xl bg-zinc-100/70 p-2"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const id = e.dataTransfer.getData("id"); const kind = e.dataTransfer.getData("kind");
              if (!id || kind !== "prospect") return;
              start(async () => { move({ id, status: col.drop }); await setProspectStatus(id, col.drop); });
            }}>
            <div className="mb-2 flex items-center gap-2 px-1.5 pt-1">
              <span className="h-2 w-2 rounded-full" style={{ background: col.color }} />
              <span className="text-sm font-semibold text-ink">{col.label}</span>
              <span className="rounded-full bg-white px-1.5 text-[11px] text-zinc-500">{list.length}</span>
              {total > 0 && <span className="ml-auto text-[11px] text-zinc-500">{eur(total)}</span>}
            </div>
            <div className="flex-1 space-y-2">
              {list.map((c) => (
                <div key={c.id} draggable={c.kind === "prospect"} onDragStart={(e) => { e.dataTransfer.setData("id", c.id); e.dataTransfer.setData("kind", c.kind); }}
                  className={`rounded-lg border-l-4 bg-white p-2.5 shadow-sm ${c.kind === "prospect" ? "cursor-grab active:cursor-grabbing" : ""}`} style={{ borderColor: col.color }}>
                  <Link href={c.href} className="text-sm font-medium text-ink hover:underline">{c.title}</Link>
                  {c.sub && <p className="truncate text-[11px] text-zinc-500">{c.sub}</p>}
                  <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                    {c.kind === "quote" ? <span className="rounded bg-sky-50 px-1.5 text-sky-700">Devis</span> : <span className="rounded bg-zinc-100 px-1.5 text-zinc-500">Prospect</span>}
                    {typeof c.score === "number" && <span className="text-zinc-400">score {c.score}</span>}
                    {c.amount ? <span className="ml-auto font-medium text-ink">{eur(c.amount)}</span> : null}
                  </div>
                </div>
              ))}
              {!list.length && <p className="px-2 py-6 text-center text-[11px] text-zinc-400">Glisse une carte ici</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
