import { unsubscribe } from "@/app/actions/prospection";

export const metadata = { robots: { index: false } };

export default async function Unsubscribe({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ok = /^[0-9a-f-]{36}$/i.test(token) ? await unsubscribe(token) : null;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center text-sm">
        {ok?.ok ? (<><p className="text-lg font-semibold text-ink">Désinscription confirmée</p><p className="mt-2 text-zinc-600">Vous ne recevrez plus de message d&apos;Arthur Picaud. Toutes nos excuses pour le dérangement.</p></>)
          : (<><p className="text-lg font-semibold text-ink">Lien invalide</p><p className="mt-2 text-zinc-600">Pour ne plus être contacté, répondez simplement « STOP » au message reçu.</p></>)}
      </div>
    </main>
  );
}
