"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { getViewer, supabaseAdmin } from "../../lib/supabase";
import { cometStartingQuote, normalizeCometQuote } from "../../lib/comet-pricing";
import { cometSnapshot, quoteEmail, QUOTE_DAYS } from "../../lib/quote-send";
import { sendEmail } from "../../lib/mail";
import { ADMIN_EMAIL, SITE_URL } from "../../lib/env";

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

// ---------- Sending the Comet quote (works like the Launchpad one) ----------
// The send record (link, agreement, acceptance, past quotes) lives in comet_quotes.
const cleanId = (v) => String(v || "").replace(/[^a-zA-Z0-9-]/g, "").slice(0, 60);
const tableMsg = (e) => (e && /comet_quotes/.test(e.message) ? "the comet_quotes table is not in the database yet." : e?.message);

function agreementFilename(lang, artistName) {
  const base = lang === "es" ? "Contrato de Servicio Comet" : "Comet Service Agreement";
  const who = String(artistName || "").replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 80);
  return who ? `${base} - ${who}.pdf` : `${base}.pdf`;
}

// Send the saved Comet quote: a branded email with this artist's Comet agreement attached and a
// private link where they accept it. Sending again replaces the old link.
// test: only to this address (or the agency inbox), with a preview link. Nothing is saved, the artist gets nothing.
export async function sendCometQuote(artistId, test = false, testTo = "") {
  await requireAdmin();
  const admin = supabaseAdmin();
  const id = cleanId(artistId);
  const { data: artist } = await admin.from("artists").select("id, name, email, lang, comet_quote").eq("id", id).maybeSingle();
  if (!artist) return { error: "Artist not found." };
  if (!artist.email && !test) return { error: "Add the artist's email in Artist details first." };
  if (!artist.comet_quote?.prices) return { error: "Save the Comet quote first." };
  const { data: row, error: readError } = await admin.from("comet_quotes").select("accepted_at, agreement_path").eq("artist_id", id).maybeSingle();
  if (readError) return { error: tableMsg(readError) };
  if (row?.accepted_at && !test) return { error: "This Comet quote was already accepted." };
  const agreementPath = row?.agreement_path || "";
  if (!agreementPath) return { error: `Upload ${artist.name}'s Comet Service Agreement (PDF) below first.` };
  const file = await admin.storage.from("artist-files").download(agreementPath);
  if (file.error) return { error: "Could not read the Comet Service Agreement PDF. Upload it again." };
  const pdf = Buffer.from(await file.data.arrayBuffer()).toString("base64");

  const lang = artist.lang === "es" ? "es" : "en";
  const snap = cometSnapshot(normalizeCometQuote(artist.comet_quote, cometStartingQuote([])), lang);
  if (!(snap.total > 0)) return { error: "The quote total is $0. Tick at least one item and save." };
  const attachments = [{ filename: agreementFilename(lang, artist.name), content: pdf }];

  if (test) {
    const to = String(testTo || "").trim().slice(0, 200) || ADMIN_EMAIL();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { error: "That email address doesn't look right." };
    const mail = quoteEmail({ snap, artistName: artist.name, link: `${SITE_URL()}/quote/testc-${id}` });
    const res = await sendEmail({ to, ...mail, subject: `[TEST] ${mail.subject}`, attachments });
    return res.error ? { error: res.error } : { ok: true, test: true, to };
  }

  const token = randomBytes(24).toString("base64url");
  const link = `${SITE_URL()}/quote/${token}`;
  const mail = quoteEmail({ snap, artistName: artist.name, link });
  const res = await sendEmail({ to: artist.email, bcc: ADMIN_EMAIL(), replyTo: ADMIN_EMAIL(), ...mail, attachments });
  if (res.error) return { error: res.error };

  const now = new Date();
  const { error } = await admin.from("comet_quotes").update({
    token,
    sent_at: now.toISOString(),
    expires_at: new Date(now.getTime() + QUOTE_DAYS * 864e5).toISOString(),
    sent_lang: lang,
    sent_data: snap,
    sent_total: snap.total,
    sent_agreement: agreementPath,
    updated_at: now.toISOString(),
  }).eq("artist_id", id);
  revalidatePath(`/admin/artists/${id}/comet`);
  return error ? { error: "The email was sent, but saving the link failed: " + error.message } : { ok: true, sentAt: now.toISOString(), link: `/quote/${token}` };
}

// This artist's Comet Service Agreement: the PDF goes straight from the browser to storage.
export async function getCometAgreementTicket(artistId) {
  await requireAdmin();
  const id = cleanId(artistId);
  const admin = supabaseAdmin();
  const { data: row, error: readError } = await admin.from("comet_quotes").select("accepted_at").eq("artist_id", id).maybeSingle();
  if (readError) return { error: tableMsg(readError) };
  if (row?.accepted_at) return { error: "This Comet quote was already accepted, so its agreement can't change." };
  const path = `agency/agreements/comet-${id}-${Date.now()}.pdf`;
  const { data, error } = await admin.storage.from("artist-files").createSignedUploadUrl(path);
  if (error) return { error: error.message };
  return { path, token: data.token };
}

export async function registerCometAgreement(artistId, path) {
  await requireAdmin();
  const id = cleanId(artistId);
  if (!String(path).startsWith(`agency/agreements/comet-${id}-`)) return { error: "bad path" };
  const admin = supabaseAdmin();
  const { data: row } = await admin.from("comet_quotes").select("accepted_at").eq("artist_id", id).maybeSingle();
  if (row?.accepted_at) return { error: "This Comet quote was already accepted." };
  const { error } = await admin.from("comet_quotes").upsert({ artist_id: id, agreement_path: path, updated_at: new Date().toISOString() });
  revalidatePath(`/admin/artists/${id}/comet`);
  return error ? { error: tableMsg(error) } : { ok: true };
}

// After a Comet quote was accepted: keep it in "Past Comet quotes" and send a new one.
// The saved prices and items stay, so you only change what's different; old payments stay too.
export async function startNewCometQuote(formData) {
  await requireAdmin();
  const admin = supabaseAdmin();
  const id = cleanId(formData.get("artist_id"));
  const { data: row } = await admin.from("comet_quotes").select("*").eq("artist_id", id).maybeSingle();
  if (row?.sent_at) {
    const past = {
      sent_at: row.sent_at, sent_lang: row.sent_lang, sent_data: row.sent_data, sent_total: row.sent_total,
      sent_agreement: row.sent_agreement, accepted_at: row.accepted_at, accepted_name: row.accepted_name,
      accepted_choice: row.accepted_choice, archived_at: new Date().toISOString(),
    };
    await admin.from("comet_quotes").update({
      history: [past, ...(row.history || [])],
      token: null, sent_at: null, expires_at: null, sent_lang: null, sent_data: null, sent_total: null,
      sent_agreement: null, agreement_path: null, accepted_at: null, accepted_name: null, accepted_choice: null,
      updated_at: new Date().toISOString(),
    }).eq("artist_id", id);
  }
  revalidatePath(`/admin/artists/${id}/comet`);
  redirect(`/admin/artists/${id}/comet#comet-send`);
}
