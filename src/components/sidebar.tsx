"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Bot, Sparkles, FileText, CheckSquare, Settings, LogOut, Target, KanbanSquare } from "lucide-react";

const NAV = [
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/validations", label: "À valider", icon: CheckSquare, badgeKey: "approvals" },
  { href: "/prospects", label: "Prospection", icon: Target },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { href: "/devis", label: "Devis", icon: FileText },
  { href: "/agents", label: "Agents", icon: Bot },
  { href: "/skills", label: "Skills", icon: Sparkles },
  { href: "/parametres", label: "Paramètres", icon: Settings },
];

export function Sidebar({ pending, unread, signOut }: { pending: number; unread: number; signOut: () => Promise<void> }) {
  const path = usePathname();
  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-zinc-200 bg-white">
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded border border-ink text-xs font-bold text-ink">AP</div>
        <div>
          <p className="text-sm font-semibold text-ink">Arthur Picaud</p>
          <p className="text-[11px] text-zinc-500">Pilotage des agents</p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV.map(({ href, label, icon: Icon, badgeKey }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          const count = badgeKey === "approvals" ? pending : 0;
          return (
            <Link key={href} href={href}
              className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition ${active ? "bg-brand-50 font-medium text-brand" : "text-zinc-600 hover:bg-zinc-50 hover:text-ink"}`}>
              <Icon size={16} />
              <span className="flex-1">{label}</span>
              {count > 0 && <span className="rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white">{count}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-zinc-100 p-3">
        {unread > 0 && (
          <Link href="/validations#notifications" className="mb-2 block rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {unread} notification{unread > 1 ? "s" : ""} non lue{unread > 1 ? "s" : ""}
          </Link>
        )}
        <form action={signOut}>
          <button className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-zinc-500 hover:bg-zinc-50">
            <LogOut size={15} /> Se déconnecter
          </button>
        </form>
      </div>
    </aside>
  );
}
