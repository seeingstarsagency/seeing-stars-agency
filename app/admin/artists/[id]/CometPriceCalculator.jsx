"use client";

import { useMemo, useRef, useState } from "react";
import {
  COMET_PACKAGES, COMET_PKG_KEYS, COMET_ADDONS, COMET_ADDON_AREAS, COMET_PRESETS, COMET_TX,
  cometStage, computeCometQuote, cometQuoteText, cometPaymentPlan, stageAmount, addonAmount,
} from "../../../../lib/comet-pricing";
import { saveCometQuote, cometQuoteToPayments } from "../../comet-actions";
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
const priceInput = { width: 70, minHeight: 34, padding: "4px 6px", border: "1.5px solid #1E1B2E", borderRadius: 8, font: "14px var(--body)", textAlign: "right" };
const textInput = { minHeight: 34, padding: "4px 8px", border: "1.5px solid #1E1B2E", borderRadius: 8, font: "14px var(--body)" };
const box = { width: 20, height: 20, accentColor: "#1E1B2E", cursor: "pointer" };
const rowLine = { display: "flex", alignItems: "baseline", gap: 12, fontSize: 15, lineHeight: 1.35, paddingBottom: 8, borderBottom: "1px solid rgba(30,27,46,.15)", fontVariantNumeric: "tabular-nums" };

export default function CometPriceCalculator({ artistId, artistName = "", initial, firstRelease = "", savedAt, saved, lang = "en" }) {
  const [q, setQ] = useState(initial);
  const [msg, setMsgRaw] = useState(null);
  const setMsg = (m) => { setMsgRaw(m); if (m) showToast(m.text, m.bad ? "bad" : "ok"); };
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(!saved);
  const c = useMemo(() => computeCometQuote(q), [q]);
  const L = lang === "es" ? "es" : "en";
  const TX = COMET_TX[L];

  const update = (fn) => { setQ((prev) => { const next = structuredClone(prev); fn(next); return next; }); setDirty(true); setMsg(null); };
  const setStage = (i, k, v) => update((n) => { n.stages[i][k] = v; });
  const numVal = (v) => (v === "" ? "" : Math.max(0, Number(v)));

  function applyPreset(key) {
    const p = COMET_PRESETS.find((x) => x.key === key);
    if (!p) return;
    if (q.stages.length && !window.confirm(`Replace the stages with "${p.name}"?`)) return;
    update((n) => { n.stages = p.build(firstRelease); });
  }

  async function save() {
    setBusy(true);
    const res = await saveCometQuote(artistId, q, c.total);
    setBusy(false);
    if (res.error) return setMsg({ bad: true, text: "Could not save: " + res.error });
    setDirty(false);
    setMsg({ text: "Comet quote saved ✓" });
  }

  async function toPayments(mode) {
    const plan = cometPaymentPlan(q, c, mode, lang);
    setBusy(true);
    const res = await cometQuoteToPayments(artistId, plan);
    setBusy(false);
    if (res.error) return setMsg({ bad: true, text: "Could not add the payments: " + res.error });
    toastAfterReload(plan.length > 1 ? `${plan.length} Comet payments added ✓` : "Comet payment added ✓");
    window.location.href = `/admin/artists/${artistId}?view=payments`;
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

  const extras = COMET_ADDONS.filter((a) => addonAmount(q, a) > 0);
  const multi = q.stages.length > 1;

  return (
    <div className="row" style={{ alignItems: "flex-start" }}>
      <div className="stack" style={{ gap: 22, flexBasis: 560 }}>
        <div className="stack" style={{ gap: 8 }}>
          <strong>Start from a plan</strong>
          <div className="inline" style={{ gap: 8 }}>
            {COMET_PRESETS.map((p) => <button key={p.key} type="button" className="small-btn" onClick={() => applyPreset(p.key)}>{p.name}</button>)}
          </div>
        </div>

        <div className="stack" style={{ gap: 12 }}>
          <strong>Stages (one per release)</strong>
          {q.stages.map((s, i) => {
            const P = COMET_PACKAGES[s.pkg];
            return (
              <div key={s.id} className="panel stack" style={{ gap: 10, padding: 14 }}>
                <div className="inline" style={{ gap: 8, alignItems: "center" }}>
                  <span className="kicker" style={{ margin: 0 }}>Stage {i + 1}</span>
                  <select className="select-sm" aria-label={`Package for stage ${i + 1}`} value={s.pkg}
                    onChange={(e) => update((n) => { const k = e.target.value; n.stages[i].pkg = k; n.stages[i].price = COMET_PACKAGES[k].price; })}>
                    {COMET_PKG_KEYS.map((k) => <option key={k} value={k}>{COMET_PACKAGES[k].name} · {money(COMET_PACKAGES[k].price)}</option>)}
                  </select>
                  <span style={{ flex: 1 }} />
                  <button type="button" className="small-btn" aria-label="Move up" disabled={i === 0} onClick={() => update((n) => { [n.stages[i - 1], n.stages[i]] = [n.stages[i], n.stages[i - 1]]; })}>↑</button>
                  <button type="button" className="small-btn" aria-label="Move down" disabled={i === q.stages.length - 1} onClick={() => update((n) => { [n.stages[i + 1], n.stages[i]] = [n.stages[i], n.stages[i + 1]]; })}>↓</button>
                  <button type="button" className="small-btn" onClick={() => update((n) => { n.stages.splice(i, 1); })}>Remove</button>
                </div>
                <div className="inline" style={{ gap: 8 }}>
                  <input style={{ ...textInput, flex: "2 1 200px" }} aria-label="Release" placeholder="Release, e.g. song title or Single 2" value={s.label} maxLength={80} onChange={(e) => setStage(i, "label", e.target.value)} />
                  <input style={{ ...textInput, flex: "1 1 120px" }} aria-label="When" placeholder="When, e.g. Mar 14" value={s.when} maxLength={40} onChange={(e) => setStage(i, "when", e.target.value)} />
                </div>
                <div className="muted" style={{ fontSize: 13 }}>{P.admin} <em>About {P.hours} h of your time.</em></div>
                <div className="inline" style={{ gap: 8, fontSize: 14, alignItems: "center" }}>
                  Price $<input type="number" min="0" aria-label={`Price stage ${i + 1}`} value={s.price} style={priceInput} onChange={(e) => setStage(i, "price", numVal(e.target.value))} />
                  · Discount $<input type="number" min="0" aria-label={`Discount stage ${i + 1}`} value={s.discount} style={{ ...priceInput, width: 60 }} onChange={(e) => setStage(i, "discount", numVal(e.target.value))} />
                  {Number(s.discount) > 0 && <input style={{ ...textInput, flex: "1 1 160px" }} aria-label="Why the discount (the artist sees this)" placeholder="Why (the artist sees this)" value={s.discountNote} maxLength={80} onChange={(e) => setStage(i, "discountNote", e.target.value)} />}
                  <strong style={{ marginLeft: "auto" }}>{money(stageAmount(s))}</strong>
                </div>
              </div>
            );
          })}
          <div className="inline" style={{ gap: 8 }}>
            <button type="button" className="small-btn" onClick={() => update((n) => { n.stages.push(cometStage(n.stages.length ? "full" : "mini", n.stages.length ? `Release ${n.stages.length + 1}` : firstRelease || "Release 1")); })}>+ Add a release</button>
            <button type="button" className="small-btn" onClick={() => update((n) => { n.stages.push(cometStage("orbit", "Monthly check-ins · 3 months")); })}>+ Add Orbit check-ins</button>
          </div>
        </div>

        <div className="tablewrap">
          <table className="table" style={{ minWidth: 460 }}>
            <thead><tr><th>Creative add-ons (the artist films unless you add these)</th><th style={{ textAlign: "center" }}>Price</th><th style={{ textAlign: "center" }}>Include</th></tr></thead>
            <tbody>{COMET_ADDONS.map((a) => (
              <tr key={a.key}>
                <td style={cell}>{a.name}<span className="muted" style={{ display: "block", fontSize: 13 }}>{a.note}</span></td>
                <td style={num}>$<input type="number" min="0" aria-label={`Price: ${a.name}`} value={q.addons.prices[a.key]} style={priceInput}
                  onChange={(e) => { const v = e.target.value; update((n) => { n.addons.prices[a.key] = numVal(v); }); }} />
                  {a.per && <span style={{ display: "block", fontSize: 13, marginTop: 4 }}>per {a.per} ×{" "}
                    <input type="number" min="0" max="60" aria-label={`How many: ${a.name}`} value={q.addons.qty?.[a.key] ?? ""} style={{ ...priceInput, width: 46 }}
                      onChange={(e) => { const v = e.target.value; update((n) => { n.addons.qty[a.key] = v === "" ? "" : Math.min(60, Math.max(0, Math.floor(Number(v)))); }); }} /></span>}</td>
                <td style={num}><input type="checkbox" style={box} checked={!!q.addons.on[a.key]} aria-label={`Include ${a.name}`} onChange={(e) => update((n) => { n.addons.on[a.key] = e.target.checked; })} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>

        <div className="stack" style={{ gap: 10, fontSize: 15 }}>
          <strong>Rules</strong>
          <div className="inline">
            Round to $<input type="number" min="1" aria-label="Round to" value={q.rules.round} style={{ ...priceInput, width: 52 }} onChange={(e) => { const v = e.target.value; update((n) => { n.rules.round = v; }); }} />
          </div>
          <label className="opt" style={{ alignSelf: "flex-start", borderRadius: 12 }}>
            <input type="checkbox" checked={!!q.rules.rush} onChange={(e) => update((n) => { n.rules.rush = e.target.checked; })} />
            Rush: first release in less than 3 weeks (+
            <input type="number" min="0" aria-label="Rush fee %" value={q.rules.rushPct} style={{ ...priceInput, width: 52 }} onChange={(e) => { const v = e.target.value; update((n) => { n.rules.rushPct = v; }); }} />%)
          </label>
          {multi && (
            <label className="opt" style={{ alignSelf: "flex-start", borderRadius: 12 }}>
              <input type="checkbox" checked={!!q.terms} onChange={(e) => update((n) => { n.terms = e.target.checked; })} />
              Show the stage terms: pays before each stage, either can stop after stage 1
            </label>
          )}
          <div className="field">
            <label htmlFor="comet-quote-note">Notes for this artist (internal)</label>
            <textarea id="comet-quote-note" className="input" style={{ minHeight: 70 }} value={q.note} placeholder="e.g. their budget, what they already film themselves, the lowest price you'd accept" onChange={(e) => { const v = e.target.value; update((n) => { n.note = v; }); }} />
          </div>
          <div className="muted" style={{ fontSize: 13 }}>Your time for this quote: about {Math.round(c.hours * 10) / 10} hours{c.hours ? ` · ${money(c.total / c.hours)} an hour` : ""}. Only you see this.</div>
        </div>
      </div>

      <div className="stack" style={{ gap: 14, flexBasis: 360, position: "sticky", top: 16 }}>
        <aside ref={boxRef} className="panel stack" aria-label="Comet quote" style={{ background: "#E6EEFA", gap: 10 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <strong className="disp" style={{ fontSize: 22, lineHeight: 1.15 }}>Artist Quote - {artistName}</strong>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
              <Star size={22} fill={COMET_COLOR} stroke="#1E1B2E" strokeWidth={4} />
              Comet · Content &amp; campaign
            </span>
          </div>
          {q.stages.length ? q.stages.map((s, i) => (
            <div key={s.id} style={rowLine}>
              <span style={{ flex: "1 1 auto", minWidth: 0 }}>
                <strong>{multi ? `${i + 1}. ` : ""}{[s.label || `${TX.stage} ${i + 1}`, s.when].filter(Boolean).join(" · ")}</strong>
                <span style={{ display: "block", fontSize: 14 }}>{COMET_PACKAGES[s.pkg][L]}</span>
                {Number(s.discount) > 0 && <span style={{ display: "block", fontSize: 13 }}>−{money(Number(s.discount))} {TX.off}{s.discountNote ? `, ${s.discountNote}` : ""}</span>}
              </span>
              <span style={{ flex: "0 0 auto", fontWeight: 600 }}>{money(stageAmount(s))}</span>
            </div>
          )) : <div className="muted" style={{ fontSize: 14 }}>{TX.none}</div>}
          {extras.length > 0 && (
            <div style={rowLine}>
              <span style={{ flex: "1 1 auto" }}>✓ {TX.addons}: {extras.map((a) => COMET_ADDON_AREAS[a.key][L]).join(", ")}</span>
              <span style={{ fontWeight: 600 }}>{money(c.addons)}</span>
            </div>
          )}
          {c.rush > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15 }}><span>{TX.rush}</span><span>{money(c.rush)}</span></div>}
          <div style={{ borderTop: "2px dashed #1E1B2E", paddingTop: 10, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span>Total</span>
            <span className="disp" style={{ fontSize: 40, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{money(c.total)}</span>
          </div>
          <div className="stack" style={{ gap: 4, fontSize: 14 }}>
            {multi && q.terms && <div style={{ display: "flex", gap: 8 }}><span aria-hidden="true">✦</span><span>{TX.pay} {TX.stop}</span></div>}
            <div style={{ display: "flex", gap: 8 }}><span aria-hidden="true">✦</span><span>{q.addons.on.editing ? TX.youEdit : TX.you}</span></div>
            <div style={{ display: "flex", gap: 8 }}><span aria-hidden="true">✦</span><span>{TX.portal}</span></div>
          </div>
        </aside>

        <div className="stack" style={{ gap: 8, padding: "4px 2px" }}>
          <button type="button" className="small-btn small-btn--dark" onClick={save} disabled={busy || !dirty}>{dirty ? "Save Comet quote" : "Saved"}</button>
          <button type="button" className="small-btn small-btn--dark" onClick={downloadPdf} disabled={pdfBusy}>{pdfBusy ? "Creating PDF…" : "Download PDF"}</button>
          <button type="button" className="small-btn" onClick={copyText}>{copied ? "Copied ✓" : `Copy for email (${L === "es" ? "Spanish" : "English"})`}</button>
          {showText && <textarea readOnly className="input" aria-label="Quote text" style={{ minHeight: 160, fontSize: 13 }} value={cometQuoteText(q, c, lang)} onFocus={(e) => e.target.select()} />}
          <div className="inline" style={{ gap: 8 }}>
            {multi && <button type="button" className="small-btn" onClick={() => toPayments("stages")} disabled={busy || dirty || c.total <= 0}>Pay by stage</button>}
            <button type="button" className="small-btn" onClick={() => toPayments("halves")} disabled={busy || dirty || c.total <= 0}>Pay in 2 installments</button>
            <button type="button" className="small-btn" onClick={() => toPayments("full")} disabled={busy || dirty || c.total <= 0}>Pay in full</button>
          </div>
          {dirty && <div className="muted" style={{ fontSize: 13 }}>Save the quote before adding it to payments.</div>}
          {savedAt && !dirty && <div className="muted" style={{ fontSize: 13 }}>Last saved {new Date(savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</div>}
          {msg && <div className={msg.bad ? "alert" : "alert alert--ok"} role="status" style={{ fontSize: 14 }}>{msg.text}</div>}
        </div>
      </div>
    </div>
  );
}
