"use client";
import { useActionState } from "react";
import { importCsv } from "@/app/actions/prospection";

export function CsvImport() {
  const [state, action, pending] = useActionState(importCsv, null as null | { ok?: boolean; message?: string; error?: string });
  return (
    <form action={action} className="space-y-2">
      <input type="file" name="file" accept=".csv,text/csv" className="input" />
      <p className="text-[11px] text-zinc-500">Colonnes reconnues : entreprise, email, telephone, site, ville, contact, activite (séparateur « , » ou « ; »).</p>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.message && <p className="text-sm text-emerald-700">{state.message}</p>}
      <button className="btn-ghost" disabled={pending}>{pending ? "Import…" : "Importer"}</button>
    </form>
  );
}
