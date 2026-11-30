"use client";
import { useState } from "react";

export function CopyLink({ url }: { url: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="btn-ghost" onClick={() => { navigator.clipboard.writeText(url); setOk(true); setTimeout(() => setOk(false), 1500); }}>
      {ok ? "Lien copié ✓" : "Copier le lien client"}
    </button>
  );
}
