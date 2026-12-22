import { getViewer, supabaseAdmin } from "../../lib/supabase";
import { normalizeQuote, startingQuote } from "../../lib/pricing";
import { cometStartingQuote, normalizeCometQuote } from "../../lib/comet-pricing";
import { quoteSnapshot, cometSnapshot } from "../../lib/quote-send";

const COLS = "artist_id, sent_data, sent_lang, expires_at, accepted_at, accepted_name, accepted_choice, sent_agreement";
// Launchpad quotes live in artist_quotes, Comet quotes in comet_quotes. Same columns, same link pages.
export const quoteTable = (kind) => (kind === "comet" ? "comet_quotes" : "artist_quotes");

// The test link from "Send me a test": the saved quote as the artist would see it. Admins only; can't be accepted.
async function loadPreview(artistId, kind) {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") return { state: "missing" };
  const admin = supabaseAdmin();
  const { data: artist } = await admin.from("artists").select("id, name, email, lang, comet_quote").eq("id", artistId).maybeSingle();
  if (!artist) return { state: "missing" };
  const lang = artist.lang === "es" ? "es" : "en";
  if (kind === "comet") {
    if (!artist.comet_quote?.prices) return { state: "missing" };
    const { data: row } = await admin.from("comet_quotes").select("agreement_path").eq("artist_id", artistId).maybeSingle();
    const snap = cometSnapshot(normalizeCometQuote(artist.comet_quote, cometStartingQuote([])), lang);
    return { state: "preview", kind, quote: { sent_agreement: row?.agreement_path || null }, artist, lang, snap, payment: "" };
  }
  const { data: row } = await admin.from("artist_quotes").select("data, agreement_path").eq("artist_id", artistId).maybeSingle();
  if (!row) return { state: "missing" };
  const snap = quoteSnapshot(normalizeQuote(row.data, startingQuote([], [])), lang);
  return { state: "preview", kind: "launchpad", quote: { sent_agreement: row.agreement_path || null }, artist, lang, snap, payment: "" };
}

// Finds a sent quote by its private link. Server-only (uses the service key; the link is the permission).
export async function loadQuoteByToken(token) {
  if (!token || typeof token !== "string" || token.length < 20 || token.length > 80) return { state: "missing" };
  if (token.startsWith("test-")) return loadPreview(token.slice(5), "launchpad");
  if (token.startsWith("testc-")) return loadPreview(token.slice(6), "comet");
  const admin = supabaseAdmin();
  let kind = "launchpad";
  let { data: q } = await admin.from("artist_quotes").select(COLS).eq("token", token).maybeSingle();
  if (!q) {
    kind = "comet";
    ({ data: q } = await admin.from("comet_quotes").select(COLS).eq("token", token).maybeSingle());
  }
  if (!q?.sent_data) return { state: "missing" };
  const { data: artist } = await admin.from("artists").select("id, name, email, lang").eq("id", q.artist_id).maybeSingle();
  if (!artist) return { state: "missing" };
  const lang = q.sent_lang === "es" ? "es" : "en";
  const { data: pay } = await admin.from("agency_settings").select("value").eq("key", `payment_${lang}`).maybeSingle();
  const state = q.accepted_at ? "accepted" : new Date(q.expires_at) < new Date() ? "expired" : "open";
  return { state, kind, quote: q, artist, lang, snap: q.sent_data, payment: pay?.value || "" };
}
