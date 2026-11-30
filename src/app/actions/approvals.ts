"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function decideApproval(formData: FormData) {
  const db = await createClient();
  const id = String(formData.get("id"));
  const decision = String(formData.get("decision")) as "approved" | "rejected";
  const comment = String(formData.get("comment") ?? "") || null;
  const { data: a } = await db.from("approvals").update({ status: decision, decision_comment: comment, decided_at: new Date().toISOString() }).eq("id", id).select("*").single();

  if (a?.entity_type === "quote" && a.entity_id) {
    if (decision === "approved") await db.from("quotes").update({ status: "sent" }).eq("id", a.entity_id);
    else await db.from("quotes").update({ status: "needs_fix" }).eq("id", a.entity_id);
  }
  if (a?.agent_id) {
    await db.from("agent_logs").insert({ agent_id: a.agent_id, run_id: a.run_id, level: "info", message: `Validation ${decision === "approved" ? "acceptée" : "refusée"} : ${a.title}`, data: { comment } });
  }
  revalidatePath("/validations"); revalidatePath("/"); revalidatePath("/devis");
  if (a?.entity_id) revalidatePath(`/devis/${a.entity_id}`);
}

export async function markAllRead() {
  const db = await createClient();
  await db.from("notifications").update({ read: true }).eq("read", false);
  revalidatePath("/validations"); revalidatePath("/");
}
