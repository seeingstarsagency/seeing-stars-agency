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

// Turn the Comet quote into payments the artist sees: one per stage, one in full, or two halves.
// The first row is due today; the others are due when their stage starts (no date yet).
export async function cometQuoteToPayments(artistId, plan) {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  if (!Array.isArray(plan) || !plan.length || plan.length > 12) return { error: "Invalid payment plan" };
  const start = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const rows = [];
  for (const p of plan) {
    const amount = Math.round(Number(p?.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) return { error: "Invalid amount" };
    const row = { artist_id: id, description: String(p.description || "Comet").slice(0, 200), amount };
    if (p.first) row.due_on = start;
    rows.push(row);
  }
  const { error } = await supabase.from("payments").insert(rows);
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: error.message } : { ok: true };
}
