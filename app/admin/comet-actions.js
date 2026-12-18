"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getViewer } from "../../lib/supabase";

async function requireAdmin() {
  const v = await getViewer();
  if (v.profile?.role !== "admin") redirect("/login");
  return v.supabase;
}

// Comet price calculator: one saved quote per artist (admin only). The full rollout lives in the
// same record under "rollout", so each save keeps the other part.
async function mergeComet(supabase, id, patch) {
  const { data: row, error: readError } = await supabase.from("artists").select("comet_quote").eq("id", id).maybeSingle();
  if (readError) return readError;
  const { error } = await supabase
    .from("artists")
    .update({ comet_quote: { ...(row?.comet_quote || {}), ...patch }, comet_quote_updated_at: new Date().toISOString() })
    .eq("id", id);
  return error;
}
const colMsg = (e) => (e && /comet_quote/.test(e.message) ? { error: "the Comet columns are not in the database yet. Run the Comet lines of supabase/schema.sql in Supabase." } : e ? { error: e.message } : { ok: true });

export async function saveCometQuote(artistId, data, total) {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  const amount = Math.round(Number(total) * 100) / 100;
  if (!Number.isFinite(amount) || !data || typeof data !== "object") return { error: "Invalid quote" };
  const { rollout, ...release } = data;
  const error = await mergeComet(supabase, id, { ...release, total: amount });
  revalidatePath(`/admin/artists/${id}/comet`);
  revalidatePath(`/admin/artists/${id}`);
  return colMsg(error);
}

export async function saveCometRollout(artistId, data, total) {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  const amount = Math.round(Number(total) * 100) / 100;
  if (!Number.isFinite(amount) || !data || typeof data !== "object") return { error: "Invalid rollout" };
  const error = await mergeComet(supabase, id, { rollout: { ...data, total: amount } });
  revalidatePath(`/admin/artists/${id}/comet`);
  return colMsg(error);
}

// Rollout payments: one row per stage; the first is due today, the rest when their stage starts.
export async function cometRolloutToPayments(artistId, plan) {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  if (!Array.isArray(plan) || !plan.length || plan.length > 14) return { error: "Invalid payment plan" };
  const start = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const rows = [];
  for (const [i, p] of plan.entries()) {
    const amount = Math.round(Number(p?.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) return { error: "Invalid amount" };
    rows.push({ artist_id: id, description: String(p.description || "Comet").slice(0, 200), amount, ...(i === 0 ? { due_on: start } : {}) });
  }
  const { error } = await supabase.from("payments").insert(rows);
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: error.message } : { ok: true };
}

// Turn the Comet quote into payments the artist sees: one, or two halves.
export async function cometQuoteToPayments(artistId, total, halves, release = "", lang = "en") {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  const amount = Math.round(Number(total) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Invalid amount" };
  const es = lang === "es";
  const name = ("Comet" + (release ? ` · ${String(release).slice(0, 80)}` : ""));
  const first = Math.round((amount / 2) * 100) / 100;
  const start = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const rows = halves
    ? [
        { artist_id: id, description: `${name} · ${es ? "50% para comenzar" : "50% to get started"}`, amount: first, due_on: start },
        { artist_id: id, description: `${name} · ${es ? "50% antes de recibir el plan" : "50% before you get the plan"}`, amount: Math.round((amount - first) * 100) / 100 },
      ]
    : [{ artist_id: id, description: name, amount, due_on: start }];
  const { error } = await supabase.from("payments").insert(rows);
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: error.message } : { ok: true };
}
