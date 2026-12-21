"use client";

import { useState } from "react";
import { hasOwn, own } from "../../../../lib/quote-text";

const editBox = { width: "100%", minHeight: 40, padding: "6px 8px", border: "1.5px solid #1E1B2E", borderRadius: 8, font: "15px/1.35 var(--body)", background: "#fff", resize: "vertical", color: "#1E1B2E" };
const linkBtn = { border: 0, background: "none", padding: 0, fontSize: 12, textDecoration: "underline", cursor: "pointer", color: "inherit", alignSelf: "flex-start" };

// Shared "Edit the quote text" behavior for the quote boxes.
// text: the saved overrides; setText: saves a new overrides object.
export default function useQuoteText(text, setText) {
  const [editing, setEditing] = useState(false);
  const t = text || {};
  const get = (k, auto) => own(t, k, auto);
  const put = (k, v) => setText({ ...t, [k]: v });
  const reset = (k) => {
    const next = { ...t };
    if (k) delete next[k];
    else for (const key of Object.keys(next)) delete next[key];
    setText(next);
  };
  const count = Object.keys(t).length;

  // A text box for one line while editing.
  const field = (k, auto, { label, placeholder, style } = {}) => (
    <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 auto", minWidth: 0 }}>
      <textarea aria-label={label || k} placeholder={placeholder || "Leave empty to hide this line"} value={get(k, auto)} onChange={(e) => put(k, e.target.value)} style={{ ...editBox, ...style }} />
      {hasOwn(t, k) && <button type="button" style={linkBtn} onClick={() => reset(k)}>Back to automatic</button>}
    </span>
  );

  const controls = (
    <>
      <button type="button" className="small-btn" onClick={() => setEditing((v) => !v)}>{editing ? "Done editing the text" : "Edit the quote text"}</button>
      {editing && <div className="muted" style={{ fontSize: 13 }}>Type over any line in the box. Empty a line to hide it. Prices still come from the calculator.</div>}
      {!editing && count > 0 && (
        <div className="muted" style={{ fontSize: 13 }}>
          {count} line{count === 1 ? "" : "s"} with your own text · <button type="button" style={{ ...linkBtn, fontSize: 13 }} onClick={() => reset()}>back to automatic</button>
        </div>
      )}
    </>
  );

  return { editing, get, field, controls };
}
