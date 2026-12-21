import { own } from "./quote-text";

// Comet price calculator: one quote per release, built like the Launchpad one.
// Everything is grouped in steps, in the order they happen: kickoff, plan, filming,
// editing, the content going out, and after the release. Prices are suggestions:
// edit them per artist. A multi-release plan (full rollout) is a separate thing below.

export const COMET_STEPS = [
  { key: "kickoff", n: 1, name: "Kickoff", when: "Right after they sign and pay, 4 to 8 weeks before the release" },
  { key: "plan", n: 2, name: "Campaign plan", when: "In their portal about a week after the kickoff" },
  { key: "filming", n: 3, name: "Filming", when: "Right after the plan, before the first post" },
  { key: "editing", n: 4, name: "Editing and visuals", when: "Before each post goes out" },
  { key: "rollout", n: 5, name: "Content goes out", when: "Starts about 2 weeks before the release" },
  { key: "after", n: 6, name: "After the release", when: "When the content ends" },
];

// type: "post" items are the content ideas; each post comes with a hook and a caption.
export const COMET_ITEMS = [
  { key: "brainstorm", step: "kickoff", name: "Brainstorm call", note: "We go through their song, lyrics, mood boards and stats, and pick the ideas together", price: 40 },
  { key: "concept", step: "plan", name: "Campaign concept", note: "One page: the big idea for this release", price: 90 },
  { key: "pillars", step: "plan", name: "Content pillars", note: "3 themes the posts keep coming back to", price: 60 },
  { key: "series", step: "plan", type: "post", name: "Series episodes", note: "The same format every time, so people come back for the next one", price: 15, per: "post" },
  { key: "views", step: "plan", type: "post", name: "Views posts", note: "Made to reach people who don't know them yet", price: 15, per: "post" },
  { key: "personality", step: "plan", type: "post", name: "Personality posts", note: "Show who they are, so new people want to follow", price: 15, per: "post" },
  { key: "releasePosts", step: "plan", type: "post", name: "Release posts", note: "Pre-save, release day, release visuals and thank-yous", price: 15, per: "post" },
  { key: "calendar", step: "plan", name: "Content calendar", note: "What to post, when and where, in their portal", price: 50 },
  { key: "walkthrough", step: "plan", name: "Plan walkthrough call", note: "I walk them through the plan once it's ready", price: 25 },
  { key: "changes", step: "plan", name: "One round of changes", note: "I adjust the plan once after they see it", price: 25 },
  { key: "filming", step: "filming", name: "Filming session, with me there", note: "I bring the shot list and direct on set, about 2 to 3 hours", price: 150, per: "session" },
  { key: "videography", step: "filming", name: "Promotional videography", note: "Video capture for teasers and announcements", price: 250 },
  { key: "photo", step: "filming", name: "Branding photography", note: "A photo session for the release", price: 300 },
  { key: "editing", step: "editing", name: "Minor video editing (add-on)", note: "Small edits from their footage. Not included unless they ask", price: 40, per: "video" },
  { key: "cover", step: "editing", name: "Cover art design", note: "Typography, graphics and the final cover files", price: 120 },
  { key: "checkin", step: "rollout", name: "Release-week check-in call", note: "What's working and what to adjust", price: 30 },
  { key: "midcheck", step: "rollout", name: "Mid-campaign check-in call", note: "Halfway through, for longer rollouts", price: 30 },
  { key: "review", step: "after", name: "Campaign review", note: "One page: what worked, what converted, what's next", price: 35 },
  { key: "orbit", step: "after", name: "Orbit, monthly check-ins", note: "Guidance only, no new posts. 3-month minimum", price: 82, per: "month" },
];
export const COMET_ALL = COMET_ITEMS;
export const COMET_POST_TYPES = COMET_ITEMS.filter((i) => i.type === "post");
const PER_QTY = { filming: 1, editing: 4, orbit: 3 };

// The ways to start a quote for one release. Each turns items on and sets the posts.
export const COMET_VERSIONS = {
  mini: { name: "Comet Mini", weeks: 4, ideas: 3, posts: { series: 3, views: 3, personality: 3, releasePosts: 3 },
    on: ["brainstorm", "series", "views", "personality", "releasePosts", "calendar", "checkin"] },
  full: { name: "Comet", weeks: 4, ideas: 5, posts: { series: 4, views: 6, personality: 4, releasePosts: 2 },
    on: ["brainstorm", "concept", "pillars", "series", "views", "personality", "releasePosts", "calendar", "walkthrough", "changes", "checkin", "review"] },
  six: { name: "Comet · 6 weeks", weeks: 6, ideas: 6, posts: { series: 6, views: 8, personality: 6, releasePosts: 4 },
    on: ["brainstorm", "concept", "pillars", "series", "views", "personality", "releasePosts", "calendar", "walkthrough", "changes", "checkin", "midcheck", "review"] },
};
export const versionPosts = (v) => Object.values(COMET_VERSIONS[v].posts).reduce((a, b) => a + b, 0);

export const COMET_RULES = { discount: 0, rush: false, rushPct: 15, minFee: 175, round: 5 };

function versionState(v) {
  const V = COMET_VERSIONS[v] || COMET_VERSIONS.full;
  // Only the plan and support items change; filming, editing, visuals and Orbit stay as they were.
  return Object.fromEntries(COMET_ITEMS.filter((i) => ["kickoff", "plan", "rollout"].includes(i.step) || i.key === "review").map((i) => [i.key, V.on.includes(i.key)]));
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

// First version: full Comet for the artist's next release; filming, editing, visuals and Orbit off.
export function cometStartingQuote(songs = []) {
  const next = cometNextSong(songs);
  return {
    release: next?.title || "",
    when: next?.when || "",
    weeks: COMET_VERSIONS.full.weeks,
    prices: Object.fromEntries(COMET_ITEMS.map((i) => [i.key, i.price])),
    qty: { ...COMET_VERSIONS.full.posts, ...PER_QTY },
    on: Object.fromEntries(COMET_ITEMS.map((i) => [i.key, COMET_VERSIONS.full.on.includes(i.key)])),
    rules: { ...COMET_RULES },
    note: "",
  };
}

export function applyCometVersion(q, v) {
  const V = COMET_VERSIONS[v];
  q.on = { ...q.on, ...versionState(v) };
  q.qty = { ...q.qty, ...V.posts };
  q.weeks = V.weeks;
}

// Fill gaps in a saved quote (e.g. items added after it was saved).
export function normalizeCometQuote(q, fallback) {
  if (!q || typeof q !== "object" || !q.on || !q.prices) return fallback;
  return {
    release: q.release ?? fallback.release,
    when: q.when ?? fallback.when,
    weeks: q.weeks || fallback.weeks,
    prices: { ...fallback.prices, ...q.prices },
    qty: { ...fallback.qty, ...(q.qty || {}) },
    on: { ...fallback.on, ...q.on },
    rules: { ...COMET_RULES, ...(q.rules || {}) },
    note: q.note || "",
    text: q.text && typeof q.text === "object" ? q.text : {},
  };
}

const n0 = (v) => Math.max(0, Number(v) || 0);
export const qtyOf = (q, i) => (i.per ? Math.floor(n0(q.qty?.[i.key])) : 1);
export const lineOf = (q, i) => n0(q.prices[i.key]) * qtyOf(q, i);
const isOn = (q, i) => !!q.on[i.key] && qtyOf(q, i) > 0;
const byKey = (k) => COMET_ITEMS.find((i) => i.key === k);
export const cometPostCount = (q) => COMET_POST_TYPES.reduce((a, i) => a + (isOn(q, i) ? qtyOf(q, i) : 0), 0);
export const stepTotal = (q, step) => COMET_ITEMS.reduce((a, i) => a + (i.step === step && q.on[i.key] ? lineOf(q, i) : 0), 0);

export function computeCometQuote(q) {
  const items = COMET_ITEMS.reduce((a, i) => a + (q.on[i.key] ? lineOf(q, i) : 0), 0);
  const r = q.rules;
  const discount = (items * Math.min(100, n0(r.discount))) / 100;
  let sub = items - discount;
  const rush = r.rush ? (sub * n0(r.rushPct)) / 100 : 0;
  sub += rush;
  const min = n0(r.minFee);
  const step = Math.max(1, Number(r.round) || 1);
  const minApplied = sub > 0 && sub < min;
  const total = sub > 0 ? Math.round(Math.max(sub, min) / step) * step : 0;
  // Reference prices of each version for this release, with the current item prices.
  const ref = Object.fromEntries(Object.entries(COMET_VERSIONS).map(([v, V]) => [v,
    COMET_ITEMS.reduce((a, i) => a + (V.on.includes(i.key) ? n0(q.prices[i.key]) * (i.type === "post" ? V.posts[i.key] || 0 : 1) : 0), 0)]));
  const posts = cometPostCount(q);
  const weeks = Math.max(1, Number(q.weeks) || 4);
  return { items, discount, rush, min, minApplied, sub, total, ref, mini: ref.mini, full: ref.full, posts, weeks, perWeek: Math.round((posts / weeks) * 10) / 10 };
}

// What the artist reads: the steps in order, as areas, never the task list. No "calls" here.
const AREA = {
  en: {
    kickoff: "Kickoff · we go through your music and pick the ideas together",
    plan: "Campaign plan · ", concept: "the campaign concept", pillars: "3 content pillars", posts: "{n} posts with hooks and captions", calendar: "a {w}-week calendar", walk: "we go over it together and adjust it once",
    filming: "Filming · ", shoots: "{n} filming sessions with us on set", shoot: "a filming session with us on set", videography: "promotional video", photo: "a photo session",
    editing: "Editing and visuals · ", edits: "{n} edited videos", edit: "1 edited video", cover: "cover art",
    rollout: "Content goes out · {w} weeks, with check-ins along the way", rolloutOne: "Content goes out · {w} weeks, with a check-in around release week",
    after: "After the release · ", review: "a review of what worked and what's next", orbit: "monthly guidance with Orbit ({n} months)",
  },
  es: {
    kickoff: "Arranque · revisamos tu música y elegimos las ideas juntos",
    plan: "Plan de campaña · ", concept: "el concepto de la campaña", pillars: "3 pilares de contenido", posts: "{n} publicaciones con ganchos y textos", calendar: "un calendario de {w} semanas", walk: "lo revisamos juntos y lo ajustamos una vez",
    filming: "Grabación · ", shoots: "{n} sesiones de grabación con nosotros", shoot: "una sesión de grabación con nosotros", videography: "video promocional", photo: "una sesión de fotos",
    editing: "Edición y visuales · ", edits: "{n} videos editados", edit: "1 video editado", cover: "la portada",
    rollout: "Publicación · {w} semanas, con revisiones en el camino", rolloutOne: "Publicación · {w} semanas, con una revisión en la semana del lanzamiento",
    after: "Después del lanzamiento · ", review: "una revisión de qué funcionó y qué sigue", orbit: "acompañamiento mensual con Orbit ({n} meses)",
  },
};
const joinList = (parts, L) => (parts.length < 2 ? parts.join("") : parts.slice(0, -1).join(", ") + (L === "es" ? " y " : " and ") + parts[parts.length - 1]);

export function cometGroups(q, L = "en") {
  const A = AREA[L];
  const on = (k) => isOn(q, byKey(k));
  const n = (k) => qtyOf(q, byKey(k));
  const w = Math.max(1, Number(q.weeks) || 4);
  const out = [];
  const push = (step, label) => { const amount = stepTotal(q, step); if (amount > 0 || label) out.push({ key: step, label, amount }); };
  if (on("brainstorm")) push("kickoff", A.kickoff);
  const plan = [];
  if (on("concept")) plan.push(A.concept);
  if (on("pillars")) plan.push(A.pillars);
  const posts = cometPostCount(q);
  if (posts) plan.push(A.posts.replace("{n}", posts));
  if (on("calendar")) plan.push(A.calendar.replace("{w}", w));
  let planLabel = plan.length ? A.plan + joinList(plan, L) : "";
  if (planLabel && (on("walkthrough") || on("changes"))) planLabel += "; " + A.walk;
  if (planLabel) push("plan", planLabel);
  const film = [];
  if (on("filming")) film.push(n("filming") === 1 ? A.shoot : A.shoots.replace("{n}", n("filming")));
  if (on("videography")) film.push(A.videography);
  if (on("photo")) film.push(A.photo);
  if (film.length) push("filming", A.filming + joinList(film, L));
  const ed = [];
  if (on("editing")) ed.push(n("editing") === 1 ? A.edit : A.edits.replace("{n}", n("editing")));
  if (on("cover")) ed.push(A.cover);
  if (ed.length) push("editing", A.editing + joinList(ed, L));
  if (on("checkin") || on("midcheck")) push("rollout", (on("checkin") && on("midcheck") ? A.rollout : A.rolloutOne).replace("{w}", w));
  const after = [];
  if (on("review")) after.push(A.review);
  if (on("orbit")) after.push(A.orbit.replace("{n}", n("orbit")));
  if (after.length) push("after", A.after + joinList(after, L));
  return out;
}

const fmt = (v) => {
  const n = Math.round(v * 100) / 100;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0, maximumFractionDigits: 2 });
};

export const COMET_TX = {
  en: { release: "Release", disc: "Discount", rush: "Rush (release in less than 3 weeks)", min: "Adjustment to the minimum price", total: "Total", none: "Choose at least one item.", you: "You handle filming, editing and posting.", youEdit: "You handle filming and posting.", youFilm: "We film together. You handle editing and posting.", youPost: "We film together and we edit. You handle posting.", portal: "Everything is in your artist portal.", editAddon: "Need minor edits? Editing can be added for an extra fee." },
  es: { release: "Lanzamiento", disc: "Descuento", rush: "Urgencia (lanzamiento en menos de 3 semanas)", min: "Ajuste al precio mínimo", total: "Total", none: "Elige al menos un ítem.", you: "Tú te encargas de grabar, editar y publicar.", youEdit: "Tú te encargas de grabar y publicar.", youFilm: "Grabamos juntos. Tú te encargas de editar y publicar.", youPost: "Grabamos juntos y nosotros editamos. Tú te encargas de publicar.", portal: "Todo queda en tu portal de artista.", editAddon: "¿Necesitas ediciones pequeñas? La edición se puede añadir con un costo adicional." },
};

// Who does what, depending on the filming sessions and editing.
export function whoDoes(T, film, edit) {
  return film && edit ? T.youPost : film ? T.youFilm : edit ? T.youEdit : T.you;
}
export const cometFilms = (q) => isOn(q, byKey("filming"));
export const cometEdits = (q) => isOn(q, byKey("editing"));

// Your own wording: any line of the artist's quote can be rewritten. q.text holds the
// lines you changed, by key; the rest stay automatic. An emptied line is hidden.
export const hasOwnText = (q, key) => !!q.text && Object.prototype.hasOwnProperty.call(q.text, key);
export const ownText = (q, key, auto) => own(q.text, key, auto);
export const cometSubtitle = (q) => ownText(q, "sub", "Comet · Content & campaign");
export function cometQuoteLines(q, L = "en") {
  return cometGroups(q, L).map((g) => ({ ...g, auto: g.label, label: ownText(q, g.key, g.label) }));
}
export function cometNotes(q, L = "en") {
  const T = COMET_TX[L === "es" ? "es" : "en"];
  const list = [{ key: "who", auto: whoDoes(T, cometFilms(q), cometEdits(q)) }];
  if (!cometEdits(q)) list.push({ key: "editAddon", auto: T.editAddon });
  list.push({ key: "portal", auto: T.portal }, { key: "extra", auto: "" });
  return list.map((x) => ({ ...x, text: ownText(q, x.key, x.auto) }));
}

export function cometQuoteText(q, c, lang = "en") {
  const L = lang === "es" ? "es" : "en";
  const T = COMET_TX[L];
  const out = [hasOwnText(q, "sub") ? cometSubtitle(q) : L === "es" ? "Comet · lo que incluye, en orden" : "Comet · what's included, in order"];
  const rel = [q.release, q.when].filter(Boolean).join(" · ");
  if (rel) out.push(`${T.release}: ${rel}`);
  out.push("");
  cometQuoteLines(q, L).filter((g) => g.label.trim()).forEach((g, i) => out.push(`${i + 1}. ${g.label}: ${fmt(g.amount)}`));
  out.push("");
  if (c.discount) out.push(`${T.disc}: -${fmt(c.discount)}`);
  if (c.rush) out.push(`${T.rush}: ${fmt(c.rush)}`);
  if (c.minApplied) out.push(`${T.min}: ${fmt(c.min - c.sub)}`);
  out.push(`${T.total}: ${fmt(c.total)}`, "", ...cometNotes(q, L).filter((x) => x.text.trim()).map((x) => `✦ ${x.text}`));
  return out.join("\n");
}

// ---------- Full rollout: several releases in a row, priced and planned together ----------
// Each release gets its own campaign (Comet Mini or Comet, priced from the table above),
// content runs about 4 weeks per release, and Orbit check-ins can run alongside.

export const ROLLOUT_DEFAULTS = {
  songs: 3, first: "mini", rest: "full", spacing: 4, lead: 3,
  loyalty: 50, orbit: true, orbitMonth: 82, start: "", name: "", filming: 0,
};
const CALLS = { mini: 2, full: 3, six: 4 };
const HOURS = { mini: 8.5, full: 17, six: 21 };
const ORBIT_HOURS = 2.3;

export function normalizeRollout(r) {
  return { ...ROLLOUT_DEFAULTS, ...(r && typeof r === "object" ? r : {}) };
}

// q is the per-release quote (for the current prices of Comet Mini and Comet).
export function computeRollout(r, q) {
  const c = computeCometQuote(q);
  const price = c.ref;
  const N = Math.min(12, Math.max(1, Math.floor(Number(r.songs) || 1)));
  const spacing = Math.max(1, Number(r.spacing) || 4);
  const lead = Math.max(0, Number(r.lead) || 0);
  const step = Math.max(1, Number(q.rules?.round) || 5);
  const stages = [];
  for (let i = 0; i < N; i++) {
    const v = i === 0 ? r.first : r.rest;
    const posts = versionPosts(v);
    const vw = COMET_VERSIONS[v].weeks;
    const off = i > 0 ? Math.min(n0(r.loyalty), price[v]) : 0;
    const shoots = Math.min(10, Math.floor(n0(r.filming)));
    const film = shoots * n0(q.prices?.filming);
    stages.push({ n: i + 1, v, name: COMET_VERSIONS[v].name, posts, ideas: COMET_VERSIONS[v].ideas, weeks: vw, calls: CALLS[v], hours: HOURS[v] + shoots * 3,
      week: lead + i * spacing, price: price[v], off, shoots, film, amount: price[v] - off + film });
  }
  const weeks = lead + (N - 1) * spacing + stages[N - 1].weeks; // planning lead + releases + the last release's content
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
  return { N, shoots, stages, weeks, months, orbitMonths, orbit, posts, ideas, calls, hours, sub, total, saved, perWeek: Math.round((posts / Math.max(1, stages.reduce((a, s) => a + s.weeks, 0))) * 10) / 10 };
}

// Approximate calendar date for a week offset from the start date (YYYY-MM-DD), or "Week n".
export function rolloutWhen(start, week, L = "en") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start || "")) return (L === "es" ? "Semana " : "Week ") + (week + 1);
  const d = new Date(start + "T12:00:00");
  d.setDate(d.getDate() + week * 7);
  return d.toLocaleDateString(L === "es" ? "es-US" : "en-US", { month: "short", day: "numeric" });
}

export const ROLLOUT_TX = {
  en: { head: "Comet · full rollout", songs: "{n} releases", release: "Release {n}", posts: "{p} posts", shoots: "{n} filming sessions", shoot: "1 filming session", about: "About {p} posts with hooks and captions over about {m} months", orbit: "Orbit · a check-in every month ({n} months)", off: "−{v} for continuing", pay: "You pay before each stage starts. Either of us can stop after the first release.", you: "You handle filming, editing and posting.", youFilm: "You handle editing and posting.", portal: "Everything is in your artist portal.", total: "Total", starts: "content starts" },
  es: { head: "Comet · plan completo", songs: "{n} lanzamientos", release: "Lanzamiento {n}", posts: "{p} publicaciones", shoots: "{n} sesiones de grabación", shoot: "1 sesión de grabación", about: "Unas {p} publicaciones con ganchos y textos en unos {m} meses", orbit: "Orbit · una revisión cada mes ({n} meses)", off: "−{v} por continuar", pay: "Pagas antes de que empiece cada etapa. Cualquiera de los dos puede parar después del primer lanzamiento.", you: "Tú te encargas de grabar, editar y publicar.", youFilm: "Tú te encargas de editar y publicar.", portal: "Todo queda en tu portal de artista.", total: "Total", starts: "el contenido empieza" },
};

export const shootLabel = (T, n) => (n === 1 ? T.shoot : T.shoots.replace("{n}", n));

// Every line of the rollout quote, automatic or rewritten by you (r.text).
export function rolloutLines(r, x, lang = "en") {
  const L = lang === "es" ? "es" : "en";
  const T = ROLLOUT_TX[L];
  const t = r.text;
  const line = (key, auto) => ({ key, auto, text: own(t, key, auto) });
  return {
    head: line("head", T.head + (r.name ? ` · ${r.name}` : "")),
    about: line("about", T.about.replace("{p}", x.posts).replace("{m}", x.months)),
    stages: x.stages.map((s) => ({
      ...s,
      title: line(`st${s.n}`, `${T.release.replace("{n}", s.n)} · ${T.starts} ${rolloutWhen(r.start, s.week, L)}`),
      detail: line(`sd${s.n}`, `${s.name} · ${T.posts.replace("{p}", s.posts)}${s.shoots ? ` · ${shootLabel(T, s.shoots)}` : ""}`),
      offText: s.off ? T.off.replace("{v}", fmt(s.off)) : "",
    })),
    orbit: x.orbitMonths ? line("orbit", T.orbit.replace("{n}", x.orbitMonths)) : null,
    notes: [line("pay", T.pay), line("who", x.shoots ? T.youFilm : T.you), line("portal", T.portal), line("extra", "")],
  };
}

export function rolloutText(r, x, lang = "en") {
  const L = lang === "es" ? "es" : "en";
  const T = ROLLOUT_TX[L];
  const R = rolloutLines(r, x, L);
  const out = [R.head.text, R.about.text, ""].filter((v, i) => i === 2 || v.trim());
  for (const s of R.stages) {
    const words = [s.title.text, s.detail.text].filter((v) => v.trim()).join(" · ");
    out.push(`${words}: ${fmt(s.amount)}${s.off ? `  (${s.offText})` : ""}`);
  }
  if (R.orbit && R.orbit.text.trim()) out.push(`${R.orbit.text}: ${fmt(x.orbit)}`);
  out.push("", `${T.total}: ${fmt(x.total)}`, "", ...R.notes.filter((n) => n.text.trim()).map((n) => `✦ ${n.text}`));
  return out.join("\n");
}
