// Comet price calculator: one quote per release, built like the Launchpad one.
// Items, suggested prices (edit them per artist) and the math. The artist always films,
// edits and posts unless an add-on says otherwise. A multi-release plan is a separate thing.

export const COMET_ITEMS = [
  { key: "concept", area: "plan", name: "Campaign concept", note: "One page: the big idea for this release", price: 90 },
  { key: "pillars", area: "plan", name: "Content pillars", note: "3 themes the posts keep coming back to", price: 60 },
  { key: "posts", area: "content", name: "Posts with hook and caption", note: "Ideas the artist can repeat: a series, views ideas, personality ideas and release posts", price: 15, per: "post", qty: 12 },
  { key: "calendar", area: "content", name: "Four-week content calendar", note: "What to post, when and where, in the artist portal", price: 50 },
  { key: "brainstorm", area: "support", name: "Brainstorm session", note: "We pick the ideas together", price: 40 },
  { key: "walkthrough", area: "support", name: "Plan walkthrough", note: "We go over the plan once it's ready", price: 25 },
  { key: "checkin", area: "support", name: "Check-in around release week", note: "What's working, what to adjust", price: 30 },
  { key: "changes", area: "support", name: "One round of changes", note: "The plan adjusted once after they see it", price: 25 },
  { key: "review", area: "review", name: "Campaign review", note: "One page after the release: what worked, what converted, what's next", price: 35 },
];

export const COMET_ADDONS = [
  { key: "filming", area: "extras", name: "Filming sessions", note: "We film the content with the artist, about 2 hours each", price: 150, per: "session", qty: 1 },
  { key: "editing", area: "extras", name: "Video editing", note: "We edit from footage the artist films", price: 40, per: "video", qty: 4 },
  { key: "videography", area: "extras", name: "Promotional videography", note: "Video capture for teasers and announcements", price: 250 },
  { key: "photo", area: "extras", name: "Branding photography", note: "A photo session for the release", price: 300 },
  { key: "cover", area: "extras", name: "Cover art design", note: "Typography, graphics and final cover files", price: 120 },
];

export const COMET_ALL = [...COMET_ITEMS, ...COMET_ADDONS];

// The two versions of Comet for one release. "Comet Mini" is the small way to start.
export const COMET_VERSIONS = {
  mini: { name: "Comet Mini", posts: 12, on: ["posts", "calendar", "brainstorm", "checkin"] },
  full: { name: "Comet", posts: 16, on: ["concept", "pillars", "posts", "calendar", "brainstorm", "walkthrough", "checkin", "changes", "review"] },
};

export const COMET_RULES = { discount: 0, rush: false, rushPct: 15, minFee: 175, round: 5 };

function versionState(v) {
  const V = COMET_VERSIONS[v] || COMET_VERSIONS.full;
  return Object.fromEntries(COMET_ITEMS.map((i) => [i.key, V.on.includes(i.key)]));
}

// The artist's next release: the closest upcoming song, or the newest one without a date.
export function cometNextSong(songs = []) {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = songs.filter((s) => s.release_date && s.release_date >= today).sort((x, y) => x.release_date.localeCompare(y.release_date))[0];
  const song = upcoming || songs.find((s) => !s.release_date);
  if (!song) return null;
  const when = song.release_date ? new Date(song.release_date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  return { title: song.title, when };
}

// First version: full Comet for the artist's next release, add-ons off.
export function cometStartingQuote(songs = []) {
  const next = cometNextSong(songs);
  return {
    release: next?.title || "",
    when: next?.when || "",
    prices: Object.fromEntries(COMET_ALL.map((i) => [i.key, i.price])),
    qty: { posts: COMET_VERSIONS.full.posts, editing: 4, filming: 1 },
    on: { ...versionState("full"), ...Object.fromEntries(COMET_ADDONS.map((i) => [i.key, false])) },
    rules: { ...COMET_RULES },
    note: "",
  };
}

export function applyCometVersion(q, v) {
  q.on = { ...q.on, ...versionState(v) };
  q.qty = { ...q.qty, posts: COMET_VERSIONS[v].posts };
}

// Fill gaps in a saved quote (e.g. items added after it was saved).
export function normalizeCometQuote(q, fallback) {
  if (!q || typeof q !== "object" || !q.on || !q.prices) return fallback;
  return {
    release: q.release ?? fallback.release,
    when: q.when ?? fallback.when,
    prices: { ...fallback.prices, ...q.prices },
    qty: { ...fallback.qty, ...(q.qty || {}) },
    on: { ...fallback.on, ...q.on },
    rules: { ...COMET_RULES, ...(q.rules || {}) },
    note: q.note || "",
  };
}

const n0 = (v) => Math.max(0, Number(v) || 0);
export const qtyOf = (q, i) => (i.per ? Math.floor(n0(q.qty?.[i.key])) : 1);
export const lineOf = (q, i) => n0(q.prices[i.key]) * qtyOf(q, i);

export function computeCometQuote(q) {
  const sum = (list, on = true) => list.reduce((a, i) => a + (!on || q.on[i.key] ? lineOf(q, i) : 0), 0);
  const items = sum(COMET_ITEMS);
  const addons = sum(COMET_ADDONS);
  const r = q.rules;
  const discount = ((items + addons) * Math.min(100, n0(r.discount))) / 100;
  let sub = items + addons - discount;
  const rush = r.rush ? (sub * n0(r.rushPct)) / 100 : 0;
  sub += rush;
  const min = n0(r.minFee);
  const step = Math.max(1, Number(r.round) || 1);
  const minApplied = sub > 0 && sub < min;
  const total = sub > 0 ? Math.round(Math.max(sub, min) / step) * step : 0;
  // Reference prices for this release, with the current item prices.
  const ref = (v) => {
    const V = COMET_VERSIONS[v];
    return COMET_ITEMS.reduce((a, i) => a + (V.on.includes(i.key) ? n0(q.prices[i.key]) * (i.per ? V.posts : 1) : 0), 0);
  };
  return { items, addons, discount, rush, min, minApplied, sub, total, mini: ref("mini"), full: ref("full") };
}

// What the artist reads: areas, not the task list.
export const COMET_AREAS = [
  { key: "plan", en: "Campaign plan · the concept and content pillars for this release", es: "Plan de campaña · el concepto y los pilares de contenido de este lanzamiento" },
  { key: "content", en: "Content · {n} posts with hooks and captions, in a four-week calendar", es: "Contenido · {n} publicaciones con ganchos y textos, en un calendario de cuatro semanas", plain: { en: "Content · ideas with hooks and captions", es: "Contenido · ideas con ganchos y textos" } },
  { key: "support", en: "Guidance · we choose the ideas together and adjust along the way", es: "Acompañamiento · elegimos las ideas juntos y ajustamos en el camino" },
  { key: "review", en: "Campaign review · what worked and what's next", es: "Revisión de la campaña · qué funcionó y qué sigue" },
  { key: "extras", en: "Extras · ", es: "Extras · " },
];
const EXTRA_NAMES = { filming: { en: "filming sessions", es: "sesiones de grabación" }, editing: { en: "video editing", es: "edición de video" }, videography: { en: "promotional video", es: "video promocional" }, photo: { en: "photo session", es: "sesión de fotos" }, cover: { en: "cover art", es: "portada" } };

export function cometGroups(q, L = "en") {
  const out = [];
  for (const a of COMET_AREAS) {
    const on = COMET_ALL.filter((i) => i.area === a.key && q.on[i.key] && qtyOf(q, i) > 0);
    if (!on.length) continue;
    let label = a[L];
    if (a.key === "content") {
      const n = q.on.posts ? qtyOf(q, COMET_ITEMS.find((i) => i.key === "posts")) : 0;
      label = n ? a[L].replace("{n}", n) : a.plain[L];
      if (!q.on.calendar) label = label.replace(L === "es" ? ", en un calendario de cuatro semanas" : ", in a four-week calendar", "");
    }
    if (a.key === "extras") label += on.map((i) => EXTRA_NAMES[i.key][L] + (i.per ? ` (${qtyOf(q, i)})` : "")).join(", ");
    out.push({ key: a.key, label, amount: on.reduce((s, i) => s + lineOf(q, i), 0) });
  }
  return out;
}

const fmt = (v) => {
  const n = Math.round(v * 100) / 100;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0, maximumFractionDigits: 2 });
};

export const COMET_TX = {
  en: { release: "Release", disc: "Discount", rush: "Rush (release in less than 3 weeks)", min: "Adjustment to the minimum price", total: "Total", none: "Choose at least one item.", you: "You handle filming, editing and posting.", youEdit: "You handle filming and posting.", youFilm: "You handle editing and posting.", youPost: "You handle posting.", portal: "Everything is in your artist portal, in English and Spanish.", promise: "We never buy streams, followers or playlist placements." },
  es: { release: "Lanzamiento", disc: "Descuento", rush: "Urgencia (lanzamiento en menos de 3 semanas)", min: "Ajuste al precio mínimo", total: "Total", none: "Elige al menos un ítem.", you: "Tú te encargas de grabar, editar y publicar.", youEdit: "Tú te encargas de grabar y publicar.", youFilm: "Tú te encargas de editar y publicar.", youPost: "Tú te encargas de publicar.", portal: "Todo queda en tu portal de artista, en español e inglés.", promise: "Nunca compramos streams, seguidores ni playlists." },
};

// Who does what, depending on the filming and editing add-ons.
export function whoDoes(T, film, edit) {
  return film && edit ? T.youPost : film ? T.youFilm : edit ? T.youEdit : T.you;
}

export function cometQuoteText(q, c, lang = "en") {
  const L = lang === "es" ? "es" : "en";
  const T = COMET_TX[L];
  const out = [L === "es" ? "Comet · lo que incluye" : "Comet · what's included"];
  const rel = [q.release, q.when].filter(Boolean).join(" · ");
  if (rel) out.push(`${T.release}: ${rel}`);
  out.push("");
  for (const g of cometGroups(q, L)) out.push(`✓ ${g.label}`);
  out.push("");
  if (c.discount) out.push(`${T.disc}: -${fmt(c.discount)}`);
  if (c.rush) out.push(`${T.rush}: ${fmt(c.rush)}`);
  if (c.minApplied) out.push(`${T.min}: ${fmt(c.min - c.sub)}`);
  out.push(`${T.total}: ${fmt(c.total)}`, "", `✦ ${whoDoes(T, q.on.filming && qtyOf(q, COMET_ADDONS[0]) > 0, q.on.editing)}`, `✦ ${T.portal}`, "", T.promise);
  return out.join("\n");
}

// ---------- Full rollout: several releases in a row, priced and planned together ----------
// Each release gets its own campaign (Comet Mini or Comet, priced from the table above),
// content runs about 4 weeks per release, and Orbit check-ins can run alongside.

export const ROLLOUT_DEFAULTS = {
  songs: 3, first: "mini", rest: "full", spacing: 4, lead: 3,
  loyalty: 50, orbit: true, orbitMonth: 82, start: "", name: "", filming: 0,
};
const IDEAS = { mini: 3, full: 5 };
const CALLS = { mini: 2, full: 3 };
const HOURS = { mini: 8.5, full: 17 };
const ORBIT_HOURS = 2.3;

export function normalizeRollout(r) {
  return { ...ROLLOUT_DEFAULTS, ...(r && typeof r === "object" ? r : {}) };
}

// q is the per-release quote (for the current prices of Comet Mini and Comet).
export function computeRollout(r, q) {
  const c = computeCometQuote(q);
  const price = { mini: c.mini, full: c.full };
  const N = Math.min(12, Math.max(1, Math.floor(Number(r.songs) || 1)));
  const spacing = Math.max(1, Number(r.spacing) || 4);
  const lead = Math.max(0, Number(r.lead) || 0);
  const step = Math.max(1, Number(q.rules?.round) || 5);
  const stages = [];
  for (let i = 0; i < N; i++) {
    const v = i === 0 ? r.first : r.rest;
    const posts = COMET_VERSIONS[v].posts;
    const off = i > 0 ? Math.min(n0(r.loyalty), price[v]) : 0;
    const shoots = Math.min(10, Math.floor(n0(r.filming)));
    const film = shoots * n0(q.prices?.filming);
    stages.push({ n: i + 1, v, name: COMET_VERSIONS[v].name, posts, ideas: IDEAS[v], calls: CALLS[v], hours: HOURS[v] + shoots * 3,
      week: lead + i * spacing, price: price[v], off, shoots, film, amount: price[v] - off + film });
  }
  const weeks = lead + (N - 1) * spacing + 4; // planning lead + releases + last 4 weeks of content
  const months = Math.round((weeks / 4.33) * 2) / 2;
  const orbitMonths = r.orbit ? Math.max(1, Math.ceil(weeks / 4.33)) : 0;
  const orbit = orbitMonths * n0(r.orbitMonth);
  const posts = stages.reduce((a, s) => a + s.posts, 0);
  const ideas = stages.reduce((a, s) => a + s.ideas, 0);
  const calls = stages.reduce((a, s) => a + s.calls, 0) + orbitMonths;
  const hours = stages.reduce((a, s) => a + s.hours, 0) + orbitMonths * ORBIT_HOURS;
  const sub = stages.reduce((a, s) => a + s.amount, 0) + orbit;
  const total = Math.round(sub / step) * step;
  const saved = stages.reduce((a, s) => a + s.off, 0);
  const shoots = stages.reduce((a, s) => a + s.shoots, 0);
  return { N, shoots, stages, weeks, months, orbitMonths, orbit, posts, ideas, calls, hours, sub, total, saved, perWeek: Math.round((posts / Math.max(1, N * 4)) * 10) / 10 };
}

// Approximate calendar date for a week offset from the start date (YYYY-MM-DD), or "Week n".
export function rolloutWhen(start, week, L = "en") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start || "")) return (L === "es" ? "Semana " : "Week ") + (week + 1);
  const d = new Date(start + "T12:00:00");
  d.setDate(d.getDate() + week * 7);
  return d.toLocaleDateString(L === "es" ? "es-US" : "en-US", { month: "short", day: "numeric" });
}

export const ROLLOUT_TX = {
  en: { head: "Comet · full rollout", songs: "{n} releases", release: "Release {n}", posts: "{p} posts", shoots: "{n} filming sessions", shoot: "1 filming session", about: "About {p} posts with hooks and captions over about {m} months", orbit: "Orbit · a check-in every month ({n} months)", off: "−{v} for continuing", pay: "You pay before each stage starts. Either of us can stop after the first release.", you: "You handle filming, editing and posting.", youFilm: "You handle editing and posting.", portal: "Everything is in your artist portal, in English and Spanish.", total: "Total", starts: "content starts" },
  es: { head: "Comet · plan completo", songs: "{n} lanzamientos", release: "Lanzamiento {n}", posts: "{p} publicaciones", shoots: "{n} sesiones de grabación", shoot: "1 sesión de grabación", about: "Unas {p} publicaciones con ganchos y textos en unos {m} meses", orbit: "Orbit · una revisión cada mes ({n} meses)", off: "−{v} por continuar", pay: "Pagas antes de que empiece cada etapa. Cualquiera de los dos puede parar después del primer lanzamiento.", you: "Tú te encargas de grabar, editar y publicar.", youFilm: "Tú te encargas de editar y publicar.", portal: "Todo queda en tu portal de artista, en español e inglés.", total: "Total", starts: "el contenido empieza" },
};

export const shootLabel = (T, n) => (n === 1 ? T.shoot : T.shoots.replace("{n}", n));

export function rolloutText(r, x, lang = "en") {
  const L = lang === "es" ? "es" : "en";
  const T = ROLLOUT_TX[L];
  const out = [T.head + (r.name ? ` · ${r.name}` : ""), T.about.replace("{p}", x.posts).replace("{m}", x.months), ""];
  for (const s of x.stages) {
    out.push(`${T.release.replace("{n}", s.n)} (${T.starts} ${rolloutWhen(r.start, s.week, L)}) · ${s.name} · ${T.posts.replace("{p}", s.posts)}${s.shoots ? ` · ${shootLabel(T, s.shoots)}` : ""}: ${fmt(s.amount)}${s.off ? `  (${T.off.replace("{v}", fmt(s.off))})` : ""}`);
  }
  if (x.orbitMonths) out.push(`${T.orbit.replace("{n}", x.orbitMonths)}: ${fmt(x.orbit)}`);
  out.push("", `${T.total}: ${fmt(x.total)}`, "", `✦ ${T.pay}`, `✦ ${x.shoots ? T.youFilm : T.you}`, `✦ ${T.portal}`);
  return out.join("\n");
}
