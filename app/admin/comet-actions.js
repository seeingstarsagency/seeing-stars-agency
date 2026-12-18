"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getViewer } from "../../lib/supabase";

async function requireAdmin() {
  const v = await getViewer();
  if (v.profile?.role !== "admin") redirect("/login");
  return v.supabase;
}

// Comet price calculator: one saved quote per artist (admin only).
export async function saveCometQuote(artistId, data, total) {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  const amount = Math.round(Number(total) * 100) / 100;
  if (!Number.isFinite(amount) || !data || typeof data !== "object") return { error: "Invalid quote" };
  const { error } = await supabase
    .from("artists")
    .update({ comet_quote: { ...data, total: amount }, comet_quote_updated_at: new Date().toISOString() })
    .eq("id", id);
  revalidatePath(`/admin/artists/${id}/comet`);
  revalidatePath(`/admin/artists/${id}`);
  if (error && /comet_quote/.test(error.message)) return { error: "the Comet columns are not in the database yet. Run the Comet lines of supabase/schema.sql in Supabase." };
  return error ? { error: error.message } : { ok: true };
}

// Turn the Comet quote into payments the artist sees: one, or two halves.
export async function cometQuoteToPayments(artistId, total, halves, lang = "en") {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  const amount = Math.round(Number(total) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Invalid amount" };
  const es = lang === "es";
  const first = Math.round((amount / 2) * 100) / 100;
  const start = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const rows = halves
    ? [
        { artist_id: id, description: es ? "Comet · 50% para comenzar" : "Comet · 50% to get started", amount: first, due_on: start },
        { artist_id: id, description: es ? "Comet · 50% al entregar la campaña" : "Comet · 50% on delivery of the campaign", amount: Math.round((amount - first) * 100) / 100 },
      ]
    : [{ artist_id: id, description: "Comet", amount, due_on: start }];
  const { error } = await supabase.from("payments").insert(rows);
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: error.message } : { ok: true };
}
