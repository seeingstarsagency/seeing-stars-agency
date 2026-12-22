import { getViewer, supabaseAdmin } from "../../lib/supabase";
import { normalizeQuote, startingQuote } from "../../lib/pricing";
import { quoteSnapshot } from "../../lib/quote-send";

// The test link from "Send me a test": the saved quote as the artist would see it. Admins only; can't be accepted.
async function loadPreview(artistId) {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") return { state: "missing" };
  const admin = supabaseAdmin();
  const { data: artist } = await admin.from("artists").select("id, name, email, lang").eq("id", artistId).maybeSingle();
  const { data: row } = await admin.from("artist_quotes").select("data, agreement_path").eq("artist_id", artistId).maybeSingle();
  if (!artist || !row) return { state: "missing" };
  const lang = artist.lang === "es" ? "es" : "en";
  const snap = quoteSnapshot(normalizeQuote(row.data, startingQuote([], [])), lang);
  return { state: "preview", quote: { sent_agreement: row.agreement_path || null }, artist, lang, snap, payment: "" };
}

// Finds a sent quote by its private link. Server-only (uses the service key; the link is the permission).
export async function loadQuoteByToken(token) {
  if (!token || typeof token !== "string" || token.length < 20 || token.length > 80) return { state: "missing" };
  if (token.startsWith("test-")) return loadPreview(token.slice(5));
  const admin = supabaseAdmin();
  const { data: q } = await admin.from("artist_quotes").select("artist_id, sent_data, sent_lang, expires_at, accepted_at, accepted_name, accepted_choice, sent_agreement").eq("token", token).maybeSingle();
  if (!q?.sent_data) return { state: "missing" };
  const { data: artist } = await admin.from("artists").select("id, name, email, lang").eq("id", q.artist_id).maybeSingle();
  if (!artist) return { state: "missing" };
  const lang = q.sent_lang === "es" ? "es" : "en";
  const { data: pay } = await admin.from("agency_settings").select("value").eq("key", `payment_${lang}`).maybeSingle();
  const state = q.accepted_at ? "accepted" : new Date(q.expires_at) < new Date() ? "expired" : "open";
  return { state, quote: q, artist, lang, snap: q.sent_data, payment: pay?.value || "" };
}
