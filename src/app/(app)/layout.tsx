import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar";
import { signOut } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const { data: owner } = await supabase.from("app_owner").select("email").limit(1);
  if (!owner?.length) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-md p-6 text-sm">
          <p className="font-semibold text-ink">Accès refusé</p>
          <p className="mt-2 text-zinc-600">Le compte {String(data.claims.email)} n&apos;est pas autorisé sur cette interface.</p>
          <form action={signOut} className="mt-4"><button className="btn-ghost">Se déconnecter</button></form>
        </div>
      </main>
    );
  }

  const [{ count: pending }, { count: unread }] = await Promise.all([
    supabase.from("approvals").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("read", false),
  ]);

  return (
    <div className="flex min-h-screen">
      <Sidebar pending={pending ?? 0} unread={unread ?? 0} signOut={signOut} />
      <main className="min-w-0 flex-1 px-8 py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
