// Comet price calculator: the campaign deliverables, suggested prices (edit them per artist) and the math.
// Prices are a first suggestion: the final Comet prices are not decided yet.
// "per" items are priced per unit (e.g. per edited video) and have a quantity.

export const COMET_ITEMS = [
  { key: "concept", area: "campaign", name: "Release campaign concept", note: "Goals and actions before, during and after release day", price: 90 },
  { key: "pillars", area: "campaign", name: "Content pillars", note: "3 to 4 themes tailored to the artist's brand", price: 60 },
  { key: "calendar", area: "campaign", name: "One-month posting calendar", note: "What to post, where and when", price: 80 },
  { key: "ideas", area: "content", name: "Content ideas and hooks", note: "Ideas and hooks for each week of the campaign", price: 60 },
  { key: "copy", area: "content", name: "Captions and release copy", note: "Captions, announcement and song description", price: 70 },
  { key: "videos", area: "content", name: "Edited short videos", note: "Edited from footage the artist sends", price: 40, per: "video", qty: 4 },
  { key: "playlists", area: "listeners", name: "Playlist pitching support", note: "Editorial pitch and real independent curators; never paid placements", price: 60 },
  { key: "fans", area: "listeners", name: "Fan engagement plan", note: "Fan prompts, interactive content and newsletter ideas", price: 60 },
  { key: "review", area: "review", name: "Campaign review and next steps", note: "One email review after the release", price: 40 },
];

export const COMET_ADDONS = [
  { key: "videography", area: "creative", name: "Promotional videography", note: "Video capture for teasers and announcements", price: 250 },
  { key: "photo", area: "creative", name: "Branding photography", note: "A photo session for the single, EP or album", price: 300 },
  { key: "cover", area: "creative", name: "Cover art design", note: "Typography, graphics and final cover files", price: 120 },
];

export const COMET_ALL = [...COMET_ITEMS, ...COMET_ADDONS];
export const COMET_RULES = { discount: 0, rush: false, rushPct: 15, round: 5 };

// The next release to campaign for: the closest upcoming song, or the newest one without a date.
export function cometReleaseLabel(songs = []) {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = songs.filter((s) => s.release_date && s.release_date >= today).sort((x, y) => x.release_date.localeCompare(y.release_date))[0];
  const song = upcoming || songs.find((s) => !s.release_date);
  if (!song) return "";
  const date = song.release_date
    ? " · " + new Date(song.release_date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "";
  return `"${song.title}"${date}`;
}

// First version: every deliverable on, add-ons off; the release comes from the artist's next song.
export function cometStartingQuote(songs = []) {
  return {
    prices: Object.fromEntries(COMET_ALL.map((i) => [i.key, i.price])),
    qty: Object.fromEntries(COMET_ALL.filter((i) => i.per).map((i) => [i.key, i.qty])),
    on: {
      ...Object.fromEntries(COMET_ITEMS.map((i) => [i.key, true])),
      ...Object.fromEntries(COMET_ADDONS.map((i) => [i.key, false])),
    },
    rules: { ...COMET_RULES },
    release: cometReleaseLabel(songs),
    note: "",
  };
}

export function normalizeCometQuote(q, fallback) {
  if (!q || typeof q !== "object" || !q.on) return fallback;
  return {
    prices: { ...fallback.prices, ...(q.prices || {}) },
    qty: { ...fallback.qty, ...(q.qty || {}) },
    on: { ...fallback.on, ...(q.on || {}) },
    rules: { ...COMET_RULES, ...(q.rules || {}) },
    release: q.release || "",
    note: q.note || "",
  };
}

// What one line costs: price, times the quantity for "per" items.
export function cometLine(q, i) {
  const price = Math.max(0, Number(q.prices[i.key]) || 0);
  const qty = i.per ? Math.max(0, Math.floor(Number(q.qty?.[i.key]) || 0)) : 1;
  return price * qty;
}

export function computeCometQuote(q) {
  const items = COMET_ITEMS.reduce((a, i) => a + (q.on[i.key] ? cometLine(q, i) : 0), 0);
  const addons = COMET_ADDONS.reduce((a, i) => a + (q.on[i.key] ? cometLine(q, i) : 0), 0);
  const r = q.rules;
  const discount = ((items + addons) * Math.min(100, Math.max(0, Number(r.discount) || 0))) / 100;
  let sub = items + addons - discount;
  const rush = r.rush ? (sub * (Number(r.rushPct) || 0)) / 100 : 0;
  sub += rush;
  const step = Math.max(1, Number(r.round) || 1);
  const total = Math.round(Math.max(0, sub) / step) * step;
  return { items, addons, discount, rush, sub, total, rounding: total - sub };
}

const fmt = (v) => {
  const n = Math.round(v * 100) / 100;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0, maximumFractionDigits: 2 });
};

// What the artist reads: grouped by area, not by price per task.
export const COMET_AREAS = [
  { key: "campaign", en: "Campaign plan · concept, content pillars and posting calendar", es: "Plan de campaña · concepto, pilares de contenido y calendario" },
  { key: "content", en: "Content · ideas, hooks, captions and edited videos", es: "Contenido · ideas, ganchos, textos y videos editados" },
  { key: "listeners", en: "Reaching listeners · playlist pitching and fan plan", es: "Llegar al público · pitch a playlists y plan de fans" },
  { key: "review", en: "Campaign review and next steps", es: "Revisión de la campaña y próximos pasos" },
  { key: "creative", en: "Photo, video and cover art", es: "Foto, video y portada" },
];

// Area label for the artist; adds the number of edited videos when there are any.
export function cometAreaLabel(a, q, L) {
  const v = COMET_ALL.find((i) => i.key === "videos");
  const n = q.on.videos ? Math.max(0, Math.floor(Number(q.qty?.videos) || 0)) : 0;
  if (a.key !== "content" || !v || !n) return a[L];
  return L === "es" ? `${a.es} (${n} ${n === 1 ? "video" : "videos"})` : `${a.en} (${n} ${n === 1 ? "video" : "videos"})`;
}

export function cometQuoteText(q, c, lang = "en") {
  const L = lang === "es" ? "es" : "en";
  const T = {
    en: { head: "Comet · what's included", release: "Release", disc: "Discount", rush: "Rush", total: "Total", foot: "Campaign plan, calendar and content are delivered in your artist dashboard, in English and Spanish." },
    es: { head: "Comet · lo que incluye", release: "Lanzamiento", disc: "Descuento", rush: "Urgencia", total: "Total", foot: "El plan, el calendario y el contenido se entregan en tu panel de artista, en español e inglés." },
  }[L];
  const out = [T.head];
  if (q.release) out.push(`${T.release}: ${q.release}`);
  out.push("");
  for (const a of COMET_AREAS) {
    const on = COMET_ALL.filter((i) => i.area === a.key && q.on[i.key] && (!i.per || (Number(q.qty?.[i.key]) || 0) > 0));
    if (!on.length) continue;
    out.push(`✓ ${cometAreaLabel(a, q, L)}`);
  }
  out.push("");
  if (c.discount) out.push(`${T.disc}: -${fmt(c.discount)}`);
  if (c.rush) out.push(`${T.rush}: ${fmt(c.rush)}`);
  out.push(`${T.total}: ${fmt(c.total)}`, "", `✦ ${T.foot}`);
  return out.join("\n");
}
