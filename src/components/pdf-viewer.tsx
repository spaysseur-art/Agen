/** Affiche le vrai PDF du devis (identique au fichier envoyé au client). */
export function PdfViewer({ src, title, className = "" }: { src: string; title: string; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-lg bg-zinc-200 ring-1 ring-zinc-200 ${className}`}>
      <object data={`${src}#view=FitH&toolbar=0&navpanes=0`} type="application/pdf" aria-label={title} className="block aspect-[210/297] w-full">
        {/* Repli (certains navigateurs mobiles n'affichent pas les PDF intégrés) */}
        <div className="flex aspect-[210/297] w-full flex-col items-center justify-center gap-3 bg-white p-6 text-center text-sm text-zinc-600">
          <p>Votre navigateur n&apos;affiche pas le PDF ici.</p>
          <a href={src} target="_blank" className="btn-brand">Ouvrir le devis (PDF)</a>
        </div>
      </object>
    </div>
  );
}
