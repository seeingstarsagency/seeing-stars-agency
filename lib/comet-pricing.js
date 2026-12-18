// Comet price calculator. A Comet quote is one or more stages (one per release, plus Orbit
// check-ins), each with its own package and price, so the artist pays stage by stage.
// Packages and prices are the agency's general starting point and are edited per artist.

export const COMET_PACKAGES = {
  mini: {
    name: "Comet Mini", price: 300, hours: 8.5,
    admin: "12 posts over 4 weeks (3 a week) from 3 repeatable ideas: 1 series (3 episodes), 1 views idea, 1 personality idea, plus 3 release posts. Brainstorm call, check-in around release week, hook and caption for each post, calendar in the portal.",
    en: "Comet Mini · 12 posts over 4 weeks from 3 ideas you can repeat, with hooks, captions and a calendar",
    es: "Comet Mini · 12 publicaciones en 4 semanas a partir de 3 ideas que puedes repetir, con ganchos, textos y calendario",
  },
  small: {
    name: "Comet Mini · smaller", price: 175, hours: 5,
    admin: "8 posts, 2 a week: 3 series, 2 views, 1 personality, 2 release. No check-in call. Lowest option.",
    en: "Comet Mini, smaller · 8 posts over 4 weeks, with hooks, captions and a calendar",
    es: "Comet Mini, versión pequeña · 8 publicaciones en 4 semanas, con ganchos, textos y calendario",
  },
  full: {
    name: "Comet", price: 595, hours: 17,
    admin: "16 posts over 4 weeks (4 a week) from 5 ideas: 1 series (4 episodes), 2 views ideas, 2 personality ideas, plus 2 release posts. Campaign concept, 3 content pillars, three calls, one round of changes, campaign review.",
    en: "Comet · campaign concept, content pillars, 16 posts over 4 weeks with hooks, captions and a calendar, and a campaign review",
    es: "Comet · concepto de campaña, pilares de contenido, 16 publicaciones en 4 semanas con ganchos, textos y calendario, y revisión de la campaña",
  },
  orbit: {
    name: "Orbit check-ins", price: 245, hours: 7,
    admin: "One check-in a month for 3 months. Guidance only, no new posts. 3-month minimum.",
    en: "Orbit · one check-in a month to review what's working and plan what's next",
    es: "Orbit · una revisión al mes para ver qué funciona y planear lo que sigue",
  },
};
export const COMET_PKG_KEYS = Object.keys(COMET_PACKAGES);

export const COMET_ADDONS = [
  { key: "editing", name: "Video editing", note: "We edit from footage the artist films", price: 40, per: "video" },
  { key: "videography", name: "Promotional videography", note: "Video capture for teasers and announcements", price: 250 },
  { key: "photo", name: "Branding photography", note: "A photo session for the single, EP or album", price: 300 },
  { key: "cover", name: "Cover art design", note: "Typography, graphics and final cover files", price: 120 },
];
export const COMET_ADDON_AREAS = {
  editing: { en: "Video editing", es: "Edición de video" },
  videography: { en: "Promotional video", es: "Video promocional" },
  photo: { en: "Photo session", es: "Sesión de fotos" },
  cover: { en: "Cover art", es: "Portada" },
};

export const COMET_RULES = { rush: false, rushPct: 15, round: 5 };

let seq = 0;
export const newStageId = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;
export function cometStage(pkg = "mini", label = "", when = "") {
  return { id: newStageId(), pkg, label, when, price: COMET_PACKAGES[pkg].price, discount: 0, discountNote: "" };
}

// Ready-made plans. "first" is the artist's next song when there is one; every label and date is edited per artist.
const CONTINUE = { discount: 50, discountNote: "when you continue after the first stage" };
export const COMET_PRESETS = [
  { key: "mini", name: "Comet Mini", build: (first) => [cometStage("mini", first || "Release 1", "")] },
  { key: "full", name: "Comet", build: (first) => [cometStage("full", first || "Release 1", "")] },
  { key: "two", name: "Mini, then Comet", build: (first) => [
    cometStage("mini", first || "Release 1", ""),
    { ...cometStage("full", "Release 2", ""), ...CONTINUE },
  ] },
  { key: "fullorbit", name: "Comet + Orbit", build: (first) => [cometStage("full", first || "Release 1", ""), cometStage("orbit", "Monthly check-ins · 3 months", "")] },
  { key: "rollout", name: "Multi-release rollout", build: (first) => [
    cometStage("mini", first || "Release 1", ""),
    { ...cometStage("full", "Release 2", ""), ...CONTINUE },
    cometStage("full", "Release 3", ""),
    cometStage("orbit", "Monthly check-ins · 3 months", ""),
  ] },
];

// The artist's next release: the closest upcoming song, or the newest one without a date.
export function cometNextSong(songs = []) {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = songs.filter((s) => s.release_date && s.release_date >= today).sort((x, y) => x.release_date.localeCompare(y.release_date))[0];
  const song = upcoming || songs.find((s) => !s.release_date);
  if (!song) return null;
  const when = song.release_date ? new Date(song.release_date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  return { label: `"${song.title}"`, when };
}

export function cometStartingQuote(songs = []) {
  const next = cometNextSong(songs);
  const stage = cometStage("mini", next?.label || "Release 1", next?.when || "");
  return {
    stages: [stage],
    addons: { on: {}, prices: Object.fromEntries(COMET_ADDONS.map((a) => [a.key, a.price])), qty: { editing: 4 } },
    rules: { ...COMET_RULES },
    terms: true,
    note: "",
  };
}

export function normalizeCometQuote(q, fallback) {
  if (!q || typeof q !== "object" || !Array.isArray(q.stages)) return fallback;
  return {
    stages: q.stages.filter((s) => s && COMET_PACKAGES[s.pkg]).map((s) => ({ ...cometStage(s.pkg), ...s })),
    addons: {
      on: { ...(q.addons?.on || {}) },
      prices: { ...fallback.addons.prices, ...(q.addons?.prices || {}) },
      qty: { ...fallback.addons.qty, ...(q.addons?.qty || {}) },
    },
    rules: { ...COMET_RULES, ...(q.rules || {}) },
    terms: q.terms !== false,
    note: q.note || "",
  };
}

const n0 = (v) => Math.max(0, Number(v) || 0);
export const stageAmount = (s) => Math.max(0, n0(s.price) - n0(s.discount));
export function addonAmount(q, a) {
  if (!q.addons.on[a.key]) return 0;
  return n0(q.addons.prices[a.key]) * (a.per ? Math.floor(n0(q.addons.qty?.[a.key])) : 1);
}

export function computeCometQuote(q) {
  const stages = q.stages.reduce((t, s) => t + stageAmount(s), 0);
  const discounts = q.stages.reduce((t, s) => t + Math.min(n0(s.discount), n0(s.price)), 0);
  const addons = COMET_ADDONS.reduce((t, a) => t + addonAmount(q, a), 0);
  let sub = stages + addons;
  const rush = q.rules.rush ? (sub * n0(q.rules.rushPct)) / 100 : 0;
  sub += rush;
  const step = Math.max(1, Number(q.rules.round) || 1);
  const total = Math.round(sub / step) * step;
  const hours = q.stages.reduce((t, s) => t + (COMET_PACKAGES[s.pkg]?.hours || 0), 0);
  return { stages, discounts, addons, rush, sub, total, hours, rounding: total - sub };
}

// Payment rows: one per stage (add-ons and rush go with the first stage), or one, or two halves.
export function cometPaymentPlan(q, c, mode, lang = "en") {
  const es = lang === "es";
  const r2 = (v) => Math.round(v * 100) / 100;
  if (mode === "full") return [{ description: "Comet", amount: c.total, first: true }];
  if (mode === "halves") {
    const a = r2(c.total / 2);
    return [
      { description: es ? "Comet · 50% para comenzar" : "Comet · 50% to get started", amount: a, first: true },
      { description: es ? "Comet · 50% antes de recibir el plan" : "Comet · 50% before you get the plan", amount: r2(c.total - a) },
    ];
  }
  const rows = q.stages.map((s, i) => ({
    description: `Comet · ${s.label || (es ? `Etapa ${i + 1}` : `Stage ${i + 1}`)} · ${COMET_PACKAGES[s.pkg].name}`.slice(0, 200),
    amount: stageAmount(s), first: i === 0,
  }));
  const extra = c.total - rows.reduce((t, r) => t + r.amount, 0);
  if (rows.length) rows[0].amount = r2(rows[0].amount + extra);
  return rows.filter((r) => r.amount > 0);
}

const fmt = (v) => {
  const n = Math.round(v * 100) / 100;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0, maximumFractionDigits: 2 });
};

export const COMET_TX = {
  en: { stage: "Stage", off: "off", addons: "Extras", rush: "Rush", total: "Total", pay: "You pay before each stage starts.", stop: "Either of us can stop after the first stage.", you: "You handle filming, editing and posting.", youEdit: "You handle filming and posting.", portal: "Everything is in your artist portal, in English and Spanish.", none: "Add at least one stage." },
  es: { stage: "Etapa", off: "de descuento", addons: "Extras", rush: "Urgencia", total: "Total", pay: "Pagas antes de que empiece cada etapa.", stop: "Cualquiera de los dos puede parar después de la primera etapa.", you: "Tú te encargas de grabar, editar y publicar.", youEdit: "Tú te encargas de grabar y publicar.", portal: "Todo queda en tu portal de artista, en español e inglés.", none: "Añade al menos una etapa." },
};

export function cometQuoteText(q, c, lang = "en") {
  const L = lang === "es" ? "es" : "en";
  const T = COMET_TX[L];
  const out = [L === "es" ? "Comet · tu propuesta" : "Comet · your proposal", ""];
  q.stages.forEach((s, i) => {
    const head = [s.label || `${T.stage} ${i + 1}`, s.when].filter(Boolean).join(" · ");
    out.push(`${i + 1}. ${head}: ${fmt(stageAmount(s))}`);
    out.push(`   ${COMET_PACKAGES[s.pkg][L]}`);
    if (n0(s.discount)) out.push(`   (${fmt(n0(s.discount))} ${T.off}${s.discountNote ? ", " + s.discountNote : ""})`);
  });
  const extras = COMET_ADDONS.filter((a) => addonAmount(q, a) > 0);
  if (extras.length) out.push("", `${T.addons}: ${extras.map((a) => COMET_ADDON_AREAS[a.key][L]).join(", ")} · ${fmt(c.addons)}`);
  if (c.rush) out.push(`${T.rush}: ${fmt(c.rush)}`);
  out.push("", `${T.total}: ${fmt(c.total)}`, "");
  if (q.stages.length > 1 && q.terms) out.push(`✦ ${T.pay} ${T.stop}`);
  out.push(`✦ ${q.addons.on.editing ? T.youEdit : T.you}`, `✦ ${T.portal}`);
  return out.join("\n");
}
