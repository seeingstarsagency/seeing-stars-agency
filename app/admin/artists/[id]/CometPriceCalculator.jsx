"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { COMET_ITEMS, COMET_STEPS, COMET_VERSIONS, COMET_TX, computeCometQuote, cometGroups, cometQuoteText, applyCometVersion, lineOf, stepTotal, cometQuoteLines, cometNotes, cometSubtitle, hasOwnText } from "../../../../lib/comet-pricing";
import { saveCometQuote, cometQuoteToPayments, sendCometQuote } from "../../comet-actions";
import { showToast, toastAfterReload } from "../../Toaster";
import { Star } from "../../../components";
import { PACKAGES as PKG_INFO } from "../../../content";

const COMET_COLOR = PKG_INFO.find((p) => p.name === "Comet")?.color || "#6F93CF";

const money = (v) => {
  const n = Math.round(v * 100) / 100;
  const cents = Math.abs(n % 1) > 0.001;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 });
};
const cell = { padding: "8px 6px", borderBottom: "1px solid var(--line)", verticalAlign: "middle" };
const num = { ...cell, textAlign: "center", fontVariantNumeric: "tabular-nums" };
const priceInput = { width: 64, minHeight: 34, padding: "4px 6px", border: "1.5px solid #1E1B2E", borderRadius: 8, font: "14px var(--body)", textAlign: "right" };
const textInput = { minHeight: 36, padding: "4px 10px", border: "1.5px solid #1E1B2E", borderRadius: 8, font: "14px var(--body)" };
const box = { width: 20, height: 20, accentColor: "#1E1B2E", cursor: "pointer" };
const stepCard = { border: "1.5px solid #1E1B2E", borderRadius: 14, padding: "12px 14px 6px", background: "#fff" };
const stepNum = { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 999, background: "#E6EEFA", border: "1.5px solid #1E1B2E", fontWeight: 700, fontSize: 14, flex: "0 0 auto" };

export default function CometPriceCalculator({ artistId, artistName = "", initial, savedAt, saved, lang = "en", onQuoteChange, hasEmail = false, sent = null, hasAgreement = false }) {
  const [q, setQ] = useState(initial);
  useEffect(() => { onQuoteChange?.(q); }, [q, onQuoteChange]);
  const [msg, setMsgRaw] = useState(null);
  const setMsg = (m) => { setMsgRaw(m); if (m) showToast(m.text, m.bad ? "bad" : "ok"); };
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(!saved);
  const c = useMemo(() => computeCometQuote(q), [q]);
  const L = lang === "es" ? "es" : "en";
  const TX = COMET_TX[L];
  const lines = cometQuoteLines(q, L);
  const notes = cometNotes(q, L);
  const [editText, setEditText] = useState(false);
  const setText = (key, v) => update((n) => { n.text = { ...(n.text || {}), [key]: v }; });
  const resetText = (key) => update((n) => { const t = { ...(n.text || {}) }; if (key) delete t[key]; else for (const k of Object.keys(t)) delete t[k]; n.text = t; });
  const ownCount = Object.keys(q.text || {}).length;
  const editBox = { width: "100%", minHeight: 44, padding: "6px 8px", border: "1.5px solid #1E1B2E", borderRadius: 8, font: "15px/1.35 var(--body)", background: "#fff", resize: "vertical" };
  const resetBtn = (key) => hasOwnText(q, key) && (
    <button type="button" onClick={() => resetText(key)} style={{ border: 0, background: "none", padding: 0, fontSize: 12, textDecoration: "underline", cursor: "pointer", color: "inherit" }}>Back to automatic</button>
  );

  const update = (fn) => { setQ((prev) => { const next = structuredClone(prev); fn(next); return next; }); setDirty(true); setMsg(null); };
  const numVal = (v) => (v === "" ? "" : Math.max(0, Number(v)));

  const row = (i) => (
    <tr key={i.key}>
      <td style={cell}>{i.name}{i.note && <span className="muted" style={{ display: "block", fontSize: 13 }}>{i.note}</span>}</td>
      <td style={num}>$<input type="number" min="0" aria-label={`Price: ${i.name}`} value={q.prices[i.key]} style={priceInput}
        onChange={(e) => { const v = e.target.value; update((n) => { n.prices[i.key] = numVal(v); }); }} />
        {i.per && <span style={{ display: "block", fontSize: 13, marginTop: 4 }}>per {i.per} ×{" "}
          <input type="number" min="0" max="60" aria-label={`How many: ${i.name}`} value={q.qty?.[i.key] ?? ""} style={{ ...priceInput, width: 46 }}
            onChange={(e) => { const v = e.target.value; update((n) => { n.qty[i.key] = v === "" ? "" : Math.min(60, Math.max(0, Math.floor(Number(v)))); }); }} />
          {" "}= {money(lineOf(q, i))}</span>}</td>
      <td style={num}><input type="checkbox" style={box} checked={!!q.on[i.key]} aria-label={`Include ${i.name}`} onChange={(e) => update((n) => { n.on[i.key] = e.target.checked; })} /></td>
    </tr>
  );

  async function save() {
    setBusy(true);
    const res = await saveCometQuote(artistId, q, c.total);
    setBusy(false);
    if (res.error) return setMsg({ bad: true, text: "Could not save: " + res.error });
    setDirty(false);
    setMsg({ text: "Comet quote saved ✓" });
  }

  async function toPayments(halves) {
    setBusy(true);
    const res = await cometQuoteToPayments(artistId, c.total, halves, q.release, lang);
    setBusy(false);
    if (res.error) return setMsg({ bad: true, text: "Could not add the payments: " + res.error });
    toastAfterReload(halves ? "2 Comet installments added to Payments ✓" : "Comet payment added ✓");
    window.location.href = `/admin/artists/${artistId}?view=payments`;
  }

  // Sending the quote to the artist, and a test to you first (same as Launchpad).
  const [sentInfo, setSentInfo] = useState(sent);
  const [sending, setSending] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const accepted = !!sentInfo?.acceptedAt;
  const fmtDay = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  async function send() {
    setSending(true);
    setMsg(null);
    const res = await sendCometQuote(artistId);
    setSending(false);
    setConfirmSend(false);
    if (res.error) return setMsg({ bad: true, text: res.error });
    setSentInfo({ sentAt: res.sentAt, link: res.link });
    setMsg({ text: `Comet quote sent to ${artistName} ✓ A copy went to your inbox.` });
  }
  const [testing, setTesting] = useState(false);
  // The address for tests is remembered on this computer (shared with the Launchpad test box).
  const [testTo, setTestTo] = useState("");
  useEffect(() => { try { setTestTo(localStorage.getItem("ssa_test_email") || ""); } catch {} }, []);
  async function sendTest() {
    setTesting(true);
    setMsg(null);
    try { localStorage.setItem("ssa_test_email", testTo.trim()); } catch {}
    const res = await sendCometQuote(artistId, true, testTo.trim());
    setTesting(false);
    if (res.error) return setMsg({ bad: true, text: res.error });
    setMsg({ text: `Test sent to ${res.to} ✓ Check your inbox. ${artistName} didn't get anything.` });
  }

  const [copied, setCopied] = useState(false);
  const [showText, setShowText] = useState(false);
  async function copyText() {
    const text = cometQuoteText(q, c, lang);
    try { await navigator.clipboard.writeText(text); setCopied(true); showToast("Copied ✓ Paste it into your email"); setTimeout(() => setCopied(false), 2500); }
    catch { setMsg({ bad: true, text: "Could not copy. Select the text below instead." }); setShowText(true); }
  }

  const boxRef = useRef(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  async function downloadPdf() {
    if (!boxRef.current) return;
    setPdfBusy(true);
    try {
      const [{ toPng }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
      if (document.fonts?.ready) await document.fonts.ready;
      const png = await toPng(boxRef.current, { pixelRatio: 3, cacheBust: true, style: { position: "static", top: "auto" } });
      const img = new Image();
      img.src = png;
      await img.decode();
      const pdf = new jsPDF({ unit: "pt", format: "letter" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 54;
      let w = Math.min(420, pageW - margin * 2);
      let h = (img.height / img.width) * w;
      if (h > pageH - margin * 2) { h = pageH - margin * 2; w = (img.width / img.height) * h; }
      pdf.addImage(png, "PNG", (pageW - w) / 2, margin, w, h);
      const safe = String(artistName || "artist").replace(/[^\p{L}\p{N}\- ]+/gu, "").trim() || "artist";
      pdf.save(`Comet Quote - ${safe}.pdf`);
      showToast("PDF downloaded ✓");
    } catch {
      setMsg({ bad: true, text: "Could not create the PDF. Try again, or take a screenshot of the box." });
    }
    setPdfBusy(false);
  }

  const rel = [q.release, q.when].filter(Boolean).join(" · ");

  return (
    <div className="row" style={{ alignItems: "flex-start" }}>
      <div className="stack" style={{ gap: 22, flexBasis: 540 }}>
        <div className="stack" style={{ gap: 8 }}>
          <strong>Release</strong>
          <div className="inline" style={{ gap: 8 }}>
            <input style={{ ...textInput, flex: "2 1 220px" }} aria-label="Release title" placeholder="Song or project title" maxLength={80} value={q.release} onChange={(e) => { const v = e.target.value; update((n) => { n.release = v; }); }} />
            <input style={{ ...textInput, flex: "1 1 130px" }} aria-label="Release date" placeholder="Release date, e.g. Mar 14" maxLength={40} value={q.when} onChange={(e) => { const v = e.target.value; update((n) => { n.when = v; }); }} />
          </div>
          <div className="inline" style={{ gap: 8, alignItems: "center", fontSize: 14 }}>
            Start from:
            {Object.entries(COMET_VERSIONS).map(([k, V]) => (
              <button key={k} type="button" className="small-btn" onClick={() => update((n) => { applyCometVersion(n, k); })}>{V.name} · {money(c.ref[k])}</button>
            ))}
            <a href="#comet-rollout" className="small-btn" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }} onClick={(e) => { const el = document.getElementById("comet-rollout"); if (el) { e.preventDefault(); el.scrollIntoView({ behavior: "smooth", block: "start" }); } }}>Full rollout · several songs ↓</a>
          </div>
        </div>

        {COMET_STEPS.map((st) => {
          const items = COMET_ITEMS.filter((i) => i.step === st.key);
          return (
            <section key={st.key} style={stepCard} aria-label={`Step ${st.n}: ${st.name}`}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={stepNum}>{st.n}</span>
                <div style={{ flex: "1 1 auto", minWidth: 0 }}>
                  <strong style={{ fontSize: 16 }}>{st.name}</strong>
                  <span className="muted" style={{ display: "block", fontSize: 13 }}>{st.when}</span>
                </div>
                <strong style={{ fontVariantNumeric: "tabular-nums" }}>{money(stepTotal(q, st.key))}</strong>
              </div>
              {st.key === "rollout" && (
                <div className="inline" style={{ gap: 8, fontSize: 14, marginTop: 10 }}>
                  Rollout length
                  {[4, 6].map((w) => (
                    <label key={w} className="opt" style={{ borderRadius: 12, padding: "4px 10px" }}>
                      <input type="radio" name="comet-weeks" checked={Number(q.weeks) === w} onChange={() => update((n) => { n.weeks = w; })} /> {w} weeks
                    </label>
                  ))}
                  <span className="muted" style={{ fontSize: 13 }}>{c.posts} posts, about {c.perWeek} a week</span>
                </div>
              )}
              <div className="tablewrap" style={{ marginTop: 6 }}>
                <table className="table" style={{ minWidth: 440 }}>
                  <thead><tr><th style={{ fontSize: 12 }}>What</th><th style={{ textAlign: "center", fontSize: 12 }}>Price</th><th style={{ textAlign: "center", fontSize: 12 }}>Include</th></tr></thead>
                  <tbody>{items.map(row)}</tbody>
                </table>
              </div>
              {st.key === "plan" && <div className="muted" style={{ fontSize: 13, padding: "6px 2px" }}>{c.posts} posts in a {c.weeks}-week calendar, each with a hook and caption.</div>}
            </section>
          );
        })}

        <div className="stack" style={{ gap: 10, fontSize: 15 }}>
          <strong>Discounts and rules</strong>
          <label className="opt" style={{ alignSelf: "flex-start", borderRadius: 12 }}>
            <input type="checkbox" checked={!!q.rules.rush} onChange={(e) => update((n) => { n.rules.rush = e.target.checked; })} />
            Rush: release in less than 3 weeks (+
            <input type="number" min="0" aria-label="Rush fee %" value={q.rules.rushPct} style={{ ...priceInput, width: 52 }} onChange={(e) => { const v = e.target.value; update((n) => { n.rules.rushPct = v; }); }} />%)
          </label>
          <div className="inline">
            Discount <input type="number" min="0" max="100" aria-label="Discount %" value={q.rules.discount} style={{ ...priceInput, width: 52 }} onChange={(e) => { const v = e.target.value; update((n) => { n.rules.discount = v; }); }} />%
          </div>
          <div className="inline">
            Minimum $<input type="number" min="0" aria-label="Minimum price" value={q.rules.minFee} style={priceInput} onChange={(e) => { const v = e.target.value; update((n) => { n.rules.minFee = v; }); }} />
            · Round to $<input type="number" min="1" aria-label="Round to" value={q.rules.round} style={{ ...priceInput, width: 52 }} onChange={(e) => { const v = e.target.value; update((n) => { n.rules.round = v; }); }} />
          </div>
          <div className="field">
            <label htmlFor="comet-quote-note">Notes for this artist (internal)</label>
            <textarea id="comet-quote-note" className="input" style={{ minHeight: 70 }} value={q.note} placeholder="e.g. their budget, what they already film themselves" onChange={(e) => { const v = e.target.value; update((n) => { n.note = v; }); }} />
          </div>
        </div>
      </div>

      <div className="stack" style={{ gap: 14, flexBasis: 340, position: "sticky", top: 16 }}>
        <aside ref={boxRef} className="panel stack" aria-label="Comet quote" style={{ background: "#E6EEFA", gap: 10 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <strong className="disp" style={{ fontSize: 22, lineHeight: 1.15 }}>Artist Quote - {artistName}</strong>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
              <Star size={22} fill={COMET_COLOR} stroke="#1E1B2E" strokeWidth={4} />
              {editText ? <input aria-label="Quote subtitle" value={cometSubtitle(q)} onChange={(e) => setText("sub", e.target.value)} style={{ ...editBox, minHeight: 34, fontWeight: 600 }} /> : cometSubtitle(q)}
            </span>
            {editText && resetBtn("sub")}
            {rel && <span style={{ fontSize: 14 }}>{TX.release}: {rel}</span>}
          </div>
          {lines.length ? (editText ? lines.map((g, gi) => (
            <div key={g.key} style={{ display: "flex", flexDirection: "column", gap: 4, paddingBottom: 8, borderBottom: "1px solid rgba(30,27,46,.15)" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12, fontSize: 14 }}>
                <strong style={{ flex: "1 1 auto" }}>{gi + 1}.</strong>
                <span style={{ fontWeight: 600 }}>{money(g.amount)}</span>
              </div>
              <textarea aria-label={`Quote line ${gi + 1}`} value={g.label} onChange={(e) => setText(g.key, e.target.value)} style={editBox} />
              {resetBtn(g.key)}
            </div>
          )) : lines.filter((g) => g.label.trim()).map((g, gi) => (
            <div key={g.key} style={{ display: "flex", alignItems: "baseline", gap: 12, fontSize: 15, lineHeight: 1.35, paddingBottom: 8, borderBottom: "1px solid rgba(30,27,46,.15)", fontVariantNumeric: "tabular-nums" }}>
              <span style={{ flex: "1 1 auto", minWidth: 0, whiteSpace: "pre-line" }}><strong>{gi + 1}.</strong> {g.label}</span>
              <span style={{ flex: "0 0 auto", fontWeight: 600 }}>{money(g.amount)}</span>
            </div>
          ))) : <div className="muted" style={{ fontSize: 14 }}>{TX.none}</div>}
          {c.discount > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15 }}><span>{TX.disc}</span><span>−{money(c.discount)}</span></div>}
          {c.rush > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15 }}><span>{TX.rush}</span><span>{money(c.rush)}</span></div>}
          {c.minApplied && <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15 }}><span>{TX.min}</span><span>{money(c.min - c.sub)}</span></div>}
          <div style={{ borderTop: "2px dashed #1E1B2E", paddingTop: 10, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span>Total</span>
            <span className="disp" style={{ fontSize: 40, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{money(c.total)}</span>
          </div>
          <div className="stack" style={{ gap: 4, fontSize: 14 }}>
            {editText ? notes.map((x) => (
              <div key={x.key} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <textarea aria-label={x.key === "extra" ? "Extra line" : `Note: ${x.auto}`} placeholder={x.key === "extra" ? "Add a line of your own (optional)" : "Leave empty to hide this line"} value={x.text} onChange={(e) => setText(x.key, e.target.value)} style={{ ...editBox, minHeight: 38, fontSize: 14 }} />
                {resetBtn(x.key)}
              </div>
            )) : notes.filter((x) => x.text.trim()).map((x) => (
              <div key={x.key} style={{ display: "flex", gap: 8 }}><span aria-hidden="true">✦</span><span style={{ whiteSpace: "pre-line" }}>{x.text}</span></div>
            ))}
          </div>
        </aside>

        <div className="stack" style={{ gap: 8, padding: "4px 2px" }}>
          <div className="muted" style={{ fontSize: 13 }}>For this release: {Object.entries(COMET_VERSIONS).map(([k, V]) => `${V.name} ${money(c.ref[k])}`).join(" · ")}</div>
          <button type="button" className="small-btn" onClick={() => setEditText((v) => !v)}>{editText ? "Done editing the text" : "Edit the quote text"}</button>
          {editText && <div className="muted" style={{ fontSize: 13 }}>Type over any line in the box. Empty a line to hide it. Prices still come from the steps.</div>}
          {!editText && ownCount > 0 && <div className="muted" style={{ fontSize: 13 }}>{ownCount} line{ownCount === 1 ? "" : "s"} with your own text · <button type="button" onClick={() => resetText()} style={{ border: 0, background: "none", padding: 0, textDecoration: "underline", cursor: "pointer", color: "inherit", font: "inherit" }}>back to automatic</button></div>}
          {/* Sending the quote to the artist */}
          {accepted ? (
            <div className="alert alert--ok" role="status" style={{ fontSize: 14 }}>
              <strong>Accepted</strong> by {sentInfo.acceptedName} on {fmtDay(sentInfo.acceptedAt)} · {sentInfo.acceptedChoice === "two" ? "Pay in 2 installments" : "Pay in full"}. Their payments were created.
              {sentInfo.link && <> <a href={sentInfo.link} target="_blank" rel="noopener noreferrer">See what they accepted</a></>}
            </div>
          ) : confirmSend ? (
            <div className="stack" style={{ gap: 8, border: "1.5px solid #1E1B2E", borderRadius: 12, padding: 12, background: "#fff" }}>
              <div style={{ fontSize: 14 }}>Send this Comet quote to {artistName} by email, with the Comet Service Agreement attached{sentInfo?.sentAt ? ". The link from the earlier email will stop working" : ""}?</div>
              <div className="inline" style={{ gap: 8 }}>
                <button type="button" className="small-btn small-btn--dark" onClick={send} disabled={sending}>{sending ? "Sending…" : "Yes, send it"}</button>
                <button type="button" className="small-btn" onClick={() => setConfirmSend(false)} disabled={sending}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" className="small-btn small-btn--dark" style={{ background: "#F2C94C", color: "#1E1B2E" }} onClick={() => setConfirmSend(true)} disabled={busy || dirty || !hasEmail || !hasAgreement || c.total <= 0}>
              {sentInfo?.sentAt ? "Send quote again" : "Send quote to artist"}
            </button>
          )}
          {!accepted && !confirmSend && (
            <div className="stack" style={{ gap: 6, border: "1.5px dashed #1E1B2E", borderRadius: 12, padding: 10 }}>
              <label htmlFor="comet-test-email" style={{ fontSize: 13, fontWeight: 700 }}>Send a test to</label>
              <input id="comet-test-email" type="email" className="input" style={{ margin: 0 }} value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Your email (empty = the agency inbox)" />
              <button type="button" className="small-btn" onClick={sendTest} disabled={busy || dirty || testing || !hasAgreement || c.total <= 0}>
                {testing ? "Sending test…" : "Send me a test first"}
              </button>
            </div>
          )}
          {!accepted && !confirmSend && dirty && <div className="muted" style={{ fontSize: 13 }}>Save the quote first to send it.</div>}
          {!accepted && !hasAgreement && <div className="muted" style={{ fontSize: 13 }}>Upload {artistName}&apos;s Comet Service Agreement <a href="#comet-send">below</a> to send the quote.</div>}
          {!accepted && !hasEmail && <div className="muted" style={{ fontSize: 13 }}>Add the artist&apos;s email in Artist details to send the quote.</div>}
          {!accepted && sentInfo?.sentAt && <div className="muted" style={{ fontSize: 13 }}>Sent {fmtDay(sentInfo.sentAt)}{sentInfo.expiresAt ? ` · link open until ${fmtDay(sentInfo.expiresAt)}` : ""}{sentInfo.link ? <> · <a href={sentInfo.link} target="_blank" rel="noopener noreferrer">open their page</a></> : ""}</div>}
          <button type="button" className="small-btn small-btn--dark" onClick={save} disabled={busy || !dirty}>{dirty ? "Save Comet quote" : "Saved"}</button>
          <button type="button" className="small-btn small-btn--dark" onClick={downloadPdf} disabled={pdfBusy || editText}>{pdfBusy ? "Creating PDF…" : "Download PDF"}</button>
          <button type="button" className="small-btn" onClick={copyText}>{copied ? "Copied ✓" : `Copy for email (${L === "es" ? "Spanish" : "English"})`}</button>
          {showText && <textarea readOnly className="input" aria-label="Quote text" style={{ minHeight: 160, fontSize: 13 }} value={cometQuoteText(q, c, lang)} onFocus={(e) => e.target.select()} />}
          <div className="inline" style={{ gap: 8 }}>
            <button type="button" className="small-btn" onClick={() => toPayments(true)} disabled={busy || dirty || accepted || c.total <= 0}>Pay in 2 installments</button>
            <button type="button" className="small-btn" onClick={() => toPayments(false)} disabled={busy || dirty || accepted || c.total <= 0}>Pay in full</button>
          </div>
          {dirty && <div className="muted" style={{ fontSize: 13 }}>Save the quote before adding it to payments.</div>}
          {savedAt && !dirty && <div className="muted" style={{ fontSize: 13 }}>Last saved {new Date(savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</div>}
          {msg && <div className={msg.bad ? "alert" : "alert alert--ok"} role="status" style={{ fontSize: 14 }}>{msg.text}</div>}
        </div>
      </div>
    </div>
  );
}
