// Comet questionnaires: only about content ideas and the content plan (no pitching, no fan engagement).
// Two starting versions, Comet Mini (basics) and Full Comet (basics + target market, brand on camera, plan).
// The admin copies one for an artist in the artist's language, edits it, and sends it. The artist's copy
// (artists.comet_form) is single-language: { kind, lang, sections: [{ key, title, fields: [{ name, type, label, options }] }],
// sent_at, answers, answered_at }.

const q = (name, type, en, es, options) => ({ name, type, en, es, ...(options ? { options } : {}) });
const opts = (...pairs) => pairs.map(([en, es]) => ({ en, es: es || en }));

const SONG = {
  key: "song", en: "Your song", es: "Tu canción",
  fields: [
    q("song_title", "text", "What's the song called?", "¿Cómo se llama la canción?"),
    q("release_date", "date", "When does it come out?", "¿Cuándo sale?"),
    q("song_about", "textarea", "In one sentence, what is it about?", "En una frase, ¿de qué trata?"),
    q("song_feeling", "text", "What feeling should people have when they watch your content for it?", "¿Qué deberían sentir las personas cuando vean tu contenido de esta canción?"),
    q("hook", "text", "Which part is the hook, the 15 seconds you'd want in every video? (add the timestamp, like 0:45)", "¿Cuál es el gancho, los 15 segundos que querrías en cada video? (pon el minuto, por ejemplo 0:45)"),
  ],
};

const PLATFORMS = q("platforms", "checkbox", "Which platforms should we plan content for?", "¿Para qué plataformas planeamos el contenido?",
  opts(["Instagram"], ["TikTok"], ["YouTube Shorts"], ["Facebook"], ["Other", "Otra"]));
const CAMERA = q("on_camera", "radio", "How much do you want to be on camera?", "¿Cuánto quieres salir en cámara?",
  opts(["A lot", "Mucho"], ["Some", "Algo"], ["I'd prefer not to", "Prefiero no salir"]));
const KINDS = q("content_types", "checkbox", "Which kinds of content are you up for?", "¿Qué tipos de contenido estás dispuesto a hacer?",
  opts(["Talking to camera", "Hablar a cámara"], ["Behind the scenes", "Detrás de cámaras"], ["Lip sync", "Lip sync"], ["Dancing", "Bailar"],
    ["Trends", "Tendencias"], ["Storytelling", "Contar historias"], ["Performance clips", "Clips en vivo o interpretando"],
    ["Lyric videos", "Videos con letra"], ["Studio clips", "Clips en el estudio"]));
const NEVER = q("never_post", "textarea", "Is there anything you'd never post?", "¿Hay algo que nunca publicarías?");
const FREQ = q("frequency", "radio", "How many times a week can you realistically film and post?", "¿Cuántas veces por semana puedes grabar y publicar de verdad?",
  opts(["1–2"], ["3–4"], ["5 or more", "5 o más"]));
const FILMS = q("who_films", "radio", "Who films your content?", "¿Quién graba tu contenido?",
  opts(["Me", "Yo"], ["A friend or family member", "Un amigo o familiar"], ["A videographer", "Un videógrafo"], ["We still need someone", "Todavía necesitamos a alguien"]));
const WHERE = q("where_film", "textarea", "Where can you film? (home, studio, outdoors, a place that fits the song)", "¿Dónde puedes grabar? (casa, estudio, exteriores, un lugar que vaya con la canción)");
const HAVE = q("have_already", "textarea", "Do you already have a music video, visualizer, photos or behind-the-scenes clips for this song? What?", "¿Ya tienes video musical, visualizer, fotos o clips de detrás de cámaras de esta canción? ¿Cuáles?");

export const COMET_TEMPLATES = {
  mini: {
    name: "Comet Mini",
    sections: [
      { ...SONG, fields: SONG.fields.filter((f) => f.name !== "song_feeling") },
      { key: "content", en: "Your content", es: "Tu contenido", fields: [PLATFORMS, CAMERA, KINDS, NEVER, FREQ, FILMS, WHERE, HAVE] },
    ],
  },
  full: {
    name: "Full Comet",
    sections: [
      SONG,
      {
        key: "audience", en: "Your target market", es: "Tu público objetivo",
        fields: [
          q("ideal_listener", "textarea", "Who is your ideal listener? (age, where they live, what they do)", "¿Quién es tu oyente ideal? (edad, dónde vive, a qué se dedica)"),
          q("listener_cares", "textarea", "What do they care about, and what are they going through that connects with your music?", "¿Qué les importa, y qué están viviendo que conecta con tu música?"),
          q("similar_artists", "text", "Name 3 artists your ideal listener already follows.", "Nombra 3 artistas que tu oyente ideal ya sigue."),
          q("content_they_share", "checkbox", "What kind of content do those listeners watch and share most?", "¿Qué tipo de contenido ven y comparten más esos oyentes?",
            opts(["Funny", "Gracioso"], ["Emotional", "Emotivo"], ["Aesthetic", "Estético"], ["Relatable", "Con el que se identifican"], ["Educational", "Educativo"])),
          q("not_reaching", "textarea", "Who are you not trying to reach?", "¿A quién no buscas llegar?"),
        ],
      },
      {
        key: "brand", en: "You on camera", es: "Tú en cámara",
        fields: [
          q("three_words", "text", "3 words that describe how you want to come across online", "3 palabras que describan cómo quieres que te vean en redes"),
          q("inspo_creators", "textarea", "2 or 3 creators or artists whose content you love, and what you like about it", "2 o 3 creadores o artistas cuyo contenido te encanta, y qué te gusta de él"),
          q("other_topics", "textarea", "Topics outside music you're happy to talk about (your city, culture, day job, fashion, faith…)", "Temas fuera de la música de los que te gusta hablar (tu ciudad, cultura, trabajo, moda, fe…)"),
        ],
      },
      { key: "content", en: "Your content", es: "Tu contenido", fields: [PLATFORMS, CAMERA, KINDS, NEVER, FREQ, FILMS, WHERE, HAVE] },
      {
        key: "plan", en: "The plan", es: "El plan",
        fields: [
          q("song_story", "textarea", "The story behind the song, if you're comfortable telling it on camera", "La historia detrás de la canción, si te sientes cómodo contándola en cámara"),
          q("timing", "radio", "When should the posts go out?", "¿Cuándo deberían salir las publicaciones?",
            opts(["Before release", "Antes del lanzamiento"], ["After release", "Después del lanzamiento"], ["Both", "Ambos"])),
          q("captions", "radio", "Do you want us to write the hooks and captions, or just the ideas?", "¿Quieres que escribamos los ganchos y los textos, o solo las ideas?",
            opts(["Hooks and captions too", "También ganchos y textos"], ["Just the ideas", "Solo las ideas"])),
        ],
      },
    ],
  },
};

export const FIELD_TYPES = [
  ["text", "Short answer"],
  ["textarea", "Long answer"],
  ["radio", "Pick one"],
  ["checkbox", "Pick any"],
  ["date", "Date"],
];
const TYPE_KEYS = FIELD_TYPES.map(([k]) => k);

// A fresh, editable copy of a template in one language.
export function cometTemplate(kind, lang = "en") {
  const t = COMET_TEMPLATES[kind] || COMET_TEMPLATES.mini;
  const L = lang === "es" ? "es" : "en";
  return {
    kind: COMET_TEMPLATES[kind] ? kind : "mini",
    lang: L,
    sections: t.sections.map((s) => ({
      key: s.key,
      title: s[L],
      fields: s.fields.map((f) => ({ name: f.name, type: f.type, label: f[L], options: (f.options || []).map((o) => o[L]) })),
    })),
  };
}

// The artist's copy, in the shape FormSections / AnswersList / readAnswers use.
const COLORS = ["#FFF6D6", "#E3F1F8", "#FCE4EF", "#E8F3EA", "#F1EEFA"];
export function cometSections(form) {
  return (form?.sections || []).map((s, i) => ({
    key: s.key,
    bg: COLORS[i % COLORS.length],
    en: s.title,
    es: s.title,
    fields: s.fields.map((f) => ({
      name: f.name,
      type: f.type,
      en: f.label,
      es: f.label,
      ...(f.type === "radio" || f.type === "checkbox" ? { options: f.options.map((o) => ({ value: o, en: o, es: o })) } : {}),
    })),
  }));
}

// Reads the admin's edits back into a form. Field names: s{i}_title, s{i}_f{j}_{label|type|options|remove}, s{i}_new_{label|type|options}.
export function readCometEdits(formData, form) {
  const clean = (v, max) => String(v ?? "").trim().slice(0, max);
  const lines = (v) => String(v ?? "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 20).map((x) => x.slice(0, 120));
  const used = new Set();
  const uniq = (base) => {
    let n = base || "q";
    let i = 2;
    while (used.has(n)) n = `${base}_${i++}`;
    used.add(n);
    return n;
  };
  const field = (name, label, type, options) => {
    const t = TYPE_KEYS.includes(type) ? type : "text";
    const opt = t === "radio" || t === "checkbox" ? lines(options) : [];
    return { name: uniq(name), type: t, label, options: opt };
  };
  const sections = (form.sections || []).map((s, i) => {
    const fields = [];
    s.fields.forEach((f, j) => {
      const p = `s${i}_f${j}_`;
      if (formData.get(`${p}remove`) === "on") return;
      const label = clean(formData.get(`${p}label`), 400) || f.label;
      const out = field(f.name, label, formData.get(`${p}type`) || f.type, formData.has(`${p}options`) ? formData.get(`${p}options`) : f.options.join("\n"));
      // A choice question with no choices left becomes a short answer.
      if ((out.type === "radio" || out.type === "checkbox") && !out.options.length) out.type = "text";
      fields.push(out);
    });
    const newLabel = clean(formData.get(`s${i}_new_label`), 400);
    if (newLabel) {
      const out = field(`custom_${s.key}`, newLabel, formData.get(`s${i}_new_type`), formData.get(`s${i}_new_options`));
      if ((out.type === "radio" || out.type === "checkbox") && !out.options.length) out.type = "text";
      fields.push(out);
    }
    return { key: s.key, title: clean(formData.get(`s${i}_title`), 120) || s.title, fields };
  });
  return { ...form, sections };
}
