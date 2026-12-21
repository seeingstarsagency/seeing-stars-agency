// Your own wording on a quote: q.text holds the lines you rewrote, by key.
// Lines you didn't touch stay automatic. An emptied line is hidden.
export const hasOwn = (text, key) => !!text && typeof text === "object" && Object.prototype.hasOwnProperty.call(text, key);
export const own = (text, key, auto) => (hasOwn(text, key) ? String(text[key] ?? "") : auto);
export const shown = (s) => !!String(s ?? "").trim();
export const cleanText = (t) => (t && typeof t === "object" && !Array.isArray(t) ? t : {});
