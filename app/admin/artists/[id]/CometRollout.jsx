"use client";

import { useMemo, useRef, useState } from "react";
import { COMET_VERSIONS, ROLLOUT_TX, computeRollout, rolloutText, rolloutWhen, rolloutLines } from "../../../../lib/comet-pricing";
import useQuoteText from "./useQuoteText";
import { saveCometRollout, cometRolloutToPayments } from "../../comet-actions";
import { showToast, toastAfterReload } from "../../Toaster";
import { Star } from "../../../components";
import { PACKAGES as PKG_INFO } from "../../../content";

const COMET_COLOR = PKG_INFO.find((p) => p.name === "Comet")?.color || "#6F93CF";
const ORBIT_COLOR = PKG_INFO.find((p) => p.name === "Orbit")?.color || "#F4A6C9";
const money = (v) => {
  const n = Math.round(v * 100) / 100;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0, maximumFractionDigits: 2 });
};
const input = { width: 64, minHeight: 34, padding: "4px 6px", border: "1.5px solid #1E1B2E", borderRadius: 8, font: "14px var(--body)", textAlign: "right" };
const textInput = { minHeight: 36, padding: "4px 10px", border: "1.5px solid #1E1B2E", borderRadius: 8, font: "14px var(--body)" };
const stat = { display: "flex", flexDirection: "column", gap: 2, padding: "10px 14px", border: "1.5px solid #1E1B2E", borderRadius: 12, background: "#fff", minWidth: 120 };
const statN = { fontFamily: "var(--display, inherit)", fontWeight: 800, fontSize: 24, fontVariantNumeric: "tabular-nums" };
const rowLine = { display: "flex", alignItems: "baseline", gap: 12, fontSize: 15, lineHeight: 1.35, paddingBottom: 8, borderBottom: "1px solid rgba(30,27,46,.15)", fontVariantNumeric: "tabular-nums" };

const group = { border: "1.5px solid #1E1B2E", borderRadius: 14, padding: "12px 14px", background: "#fff", display: "flex", flexDirection: "column", gap: 10 };
const groupHead = { display: "flex", alignItems: "center", gap: 10, fontSize: 16 };
const stepNum = { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 999, background: "#E6EEFA", border: "1.5px solid #1E1B2E", fontWeight: 700, fontSize: 14 };

export default function CometRollout({ artistId, artistName = "", quote, initial, savedAt, saved, lang = "en" }) {
  const [r, setR] = useState(initial);
  const [dirty, setDirty] = useState(!saved);
  const [busy, setBusy] = useState(false);
  const x = useMemo(() => computeRollout(r, quote), [r, quote]);
  const L = lang === "es" ? "es" : "en";
  const T = ROLLOUT_TX[L];
  const set = (k, v) => { setR((p) => ({ ...p, [k]: v })); setDirty(true); };
  const numVal = (v) => (v === "" ? "" : Math.max(0, Number(v)));
  const toast = (text, bad) => showToast(text, bad ? "bad" : "ok");
  const qt = useQuoteText(r.text, (t) => set("text", t));
  const R = rolloutLines(r, x, L);
  const ed = qt.editing;
  const view = (l, style) => (l.text.trim() ? <span style={{ whiteSpace: "pre-line", ...style }}>{l.text}</span> : null);

  async function save() {
    setBusy(true);
    const res = await saveCometRollout(artistId, r, x.total);
    setBusy(false);
    if (res.error) return toast("Could not save: " + res.error, true);
    setDirty(false);
    toast("Rollout saved ✓");
  }
  async function toPayments() {
    const plan = x.stages.map((s) => ({ description: `Comet rollout · ${T.release.replace("{n}", s.n)} · ${s.name}`, amount: s.amount }));
    if (x.orbitMonths) plan.push({ description: `Orbit · ${x.orbitMonths} ${L === "es" ? "meses" : "months"}`, amount: x.orbit });
    const diff = x.total - plan.reduce((a, p) => a + p.amount, 0);
    plan[0].amount = Math.round((plan[0].amount + diff) * 100) / 100;
    setBusy(true);
    const res = await cometRolloutToPayments(artistId, plan);
    setBusy(false);
    if (res.error) return toast("Could not add the payments: " + res.error, true);
    toastAfterReload(`${plan.length} rollout payments added ✓`);
    window.location.href = `/admin/artists/${artistId}?view=payments`;
  }
  const [copied, setCopied] = useState(false);
  async function copyText() {
    try { await navigator.clipboard.writeText(rolloutText(r, x, lang)); setCopied(true); toast("Copied ✓ Paste it into your email"); setTimeout(() => setCopied(false), 2500); }
    catch { toast("Could not copy.", true); }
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
      const img = new Image(); img.src = png; await img.decode();
      const pdf = new jsPDF({ unit: "pt", format: "letter" });
      const pageW = pdf.internal.pageSize.getWidth(), pageH = pdf.internal.pageSize.getHeight(), margin = 54;
      let w = Math.min(420, pageW - margin * 2), h = (img.height / img.width) * w;
      if (h > pageH - margin * 2) { h = pageH - margin * 2; w = (img.width / img.height) * h; }
      pdf.addImage(png, "PNG", (pageW - w) / 2, margin, w, h);
      const safe = String(artistName || "artist").replace(/[^\p{L}\p{N}\- ]+/gu, "").trim() || "artist";
      pdf.save(`Comet Rollout - ${safe}.pdf`);
      toast("PDF downloaded ✓");
    } catch { toast("Could not create the PDF. Try again, or take a screenshot of the box.", true); }
    setPdfBusy(false);
  }

  const versionSelect = (k, label) => (
    <label className="inline" style={{ gap: 6, fontSize: 14 }}>{label}
      <select className="select-sm" value={r[k]} onChange={(e) => set(k, e.target.value)}>
        {Object.entries(COMET_VERSIONS).map(([v, V]) => <option key={v} value={v}>{V.name}</option>)}
      </select>
    </label>
  );

  return (
    <div className="row" style={{ alignItems: "flex-start" }}>
      <div className="stack" style={{ gap: 18, flexBasis: 540 }}>
        <div className="stack" style={{ gap: 12, fontSize: 15 }}>
          <section style={group} aria-label="The project">
            <strong style={groupHead}><span style={stepNum}>1</span> The project</strong>
            <div className="inline" style={{ gap: 8 }}>
              <input style={{ ...textInput, flex: "2 1 220px" }} aria-label="Project name" placeholder="Project, e.g. album or EP name (optional)" maxLength={80} value={r.name} onChange={(e) => set("name", e.target.value)} />
              <label className="inline" style={{ gap: 6, fontSize: 14, flex: "1 1 180px" }}>Planning starts
                <input type="date" style={textInput} value={r.start} onChange={(e) => set("start", e.target.value)} />
              </label>
            </div>
            <div className="inline" style={{ gap: 8, alignItems: "center" }}>
              Songs in the rollout
              <input type="number" min="1" max="12" aria-label="Songs in the rollout" value={r.songs} style={{ ...input, width: 56 }} onChange={(e) => set("songs", e.target.value === "" ? "" : Math.min(12, Math.max(1, Math.floor(Number(e.target.value)))))} />
            </div>
          </section>
          <section style={group} aria-label="Each release">
            <strong style={groupHead}><span style={stepNum}>2</span> Each release</strong>
            <div className="inline" style={{ gap: 14 }}>
              {versionSelect("first", "First release:")}
              {versionSelect("rest", "Each one after:")}
            </div>
            <div className="inline" style={{ gap: 8 }}>
              Planning before the first: <input type="number" min="0" max="12" aria-label="Planning weeks" value={r.lead} style={{ ...input, width: 52 }} onChange={(e) => set("lead", numVal(e.target.value))} /> weeks
              · a release every <input type="number" min="1" max="16" aria-label="Weeks between releases" value={r.spacing} style={{ ...input, width: 52 }} onChange={(e) => set("spacing", numVal(e.target.value))} /> weeks
            </div>
            <div className="muted" style={{ fontSize: 13 }}>Prices come from the one-release quote above: {Object.entries(COMET_VERSIONS).map(([v, V]) => `${V.name} ${money(computeRollout({ ...r, songs: 1, first: v }, quote).stages[0].price)}`).join(" · ")}.</div>
          </section>
          <section style={group} aria-label="Filming">
            <strong style={groupHead}><span style={stepNum}>3</span> Filming</strong>
            <div className="inline" style={{ gap: 8 }}>
              Filming sessions with you there, per release <input type="number" min="0" max="10" aria-label="Filming sessions per release" value={r.filming} style={{ ...input, width: 52 }} onChange={(e) => set("filming", e.target.value === "" ? "" : Math.min(10, Math.max(0, Math.floor(Number(e.target.value)))))} />
              <span className="muted" style={{ fontSize: 13 }}>at {money(Number(quote.prices?.filming) || 0)} each (price from step 3 above)</span>
            </div>
          </section>
          <section style={group} aria-label="Between and after releases">
            <strong style={groupHead}><span style={stepNum}>4</span> Between and after releases</strong>
            <label className="opt" style={{ alignSelf: "flex-start", borderRadius: 12 }}>
              <input type="checkbox" checked={!!r.orbit} onChange={(e) => set("orbit", e.target.checked)} />
              Orbit check-ins during the rollout, $
              <input type="number" min="0" aria-label="Orbit per month" value={r.orbitMonth} style={{ ...input, width: 56 }} onChange={(e) => set("orbitMonth", numVal(e.target.value))} /> a month
            </label>
          </section>
          <section style={group} aria-label="Price and payments">
            <strong style={groupHead}><span style={stepNum}>5</span> Price and payments</strong>
            <div className="inline" style={{ gap: 8 }}>
              $<input type="number" min="0" aria-label="Off each release after the first" value={r.loyalty} style={{ ...input, width: 56 }} onChange={(e) => set("loyalty", numVal(e.target.value))} /> off each release after the first, only if they continue
            </div>
            <div className="muted" style={{ fontSize: 13 }}>They pay before each stage starts.</div>
          </section>
        </div>

        <strong style={{ fontSize: 16 }}>What it adds up to</strong>
        <div className="inline" style={{ gap: 10 }}>
          <div style={stat}><span style={statN}>{x.posts}</span><span style={{ fontSize: 13 }}>posts to plan</span></div>
          <div style={stat}><span style={statN}>{x.ideas}</span><span style={{ fontSize: 13 }}>content ideas</span></div>
          <div style={stat}><span style={statN}>~{x.months}</span><span style={{ fontSize: 13 }}>months ({x.weeks} weeks)</span></div>
          <div style={stat}><span style={statN}>{x.calls}</span><span style={{ fontSize: 13 }}>sessions and check-ins</span></div>
          {x.shoots > 0 && <div style={stat}><span style={statN}>{x.shoots}</span><span style={{ fontSize: 13 }}>filming sessions</span></div>}
          <div style={stat}><span style={statN}>~{Math.round(x.hours)}</span><span style={{ fontSize: 13 }}>hours of your time</span></div>
        </div>

        <div className="tablewrap">
          <table className="table" style={{ minWidth: 460 }}>
            <caption style={{ textAlign: "left", fontWeight: 700, padding: "4px 0 8px" }}>Timeline, in order</caption>
            <thead><tr><th>Release</th><th>Content starts</th><th>Package</th><th style={{ textAlign: "center" }}>Weeks</th><th style={{ textAlign: "center" }}>Posts</th><th style={{ textAlign: "center" }}>Filming</th><th style={{ textAlign: "right" }}>Price</th></tr></thead>
            <tbody>
              {x.stages.map((s) => (
                <tr key={s.n}>
                  <td>{s.n}</td><td>{rolloutWhen(r.start, s.week)}</td><td>{s.name}</td><td style={{ textAlign: "center" }}>{s.weeks}</td><td style={{ textAlign: "center" }}>{s.posts}</td><td style={{ textAlign: "center" }}>{s.shoots || "—"}</td>
                  <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(s.amount)}{s.off ? <span className="muted" style={{ display: "block", fontSize: 12 }}>−{money(s.off)}</span> : null}</td>
                </tr>
              ))}
              {x.orbitMonths > 0 && <tr><td>·</td><td>Monthly</td><td>Orbit · {x.orbitMonths} months</td><td style={{ textAlign: "center" }}>—</td><td style={{ textAlign: "center" }}>—</td><td style={{ textAlign: "center" }}>—</td><td style={{ textAlign: "right" }}>{money(x.orbit)}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="muted" style={{ fontSize: 13 }}>Your rate for the rollout: {x.hours ? money(x.total / x.hours) : "—"} an hour. Only you see this side.</div>
      </div>

      <div className="stack" style={{ gap: 14, flexBasis: 340, position: "sticky", top: 16 }}>
        <aside ref={boxRef} className="panel stack" aria-label="Rollout quote" style={{ background: "#E6EEFA", gap: 10 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <strong className="disp" style={{ fontSize: 22, lineHeight: 1.15 }}>Artist Quote - {artistName}</strong>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
              <Star size={22} fill={COMET_COLOR} stroke="#1E1B2E" strokeWidth={4} />
              {ed ? qt.field("head", R.head.auto, { label: "Quote subtitle", style: { minHeight: 34, fontWeight: 600 } }) : view(R.head)}
            </span>
            {ed ? qt.field("about", R.about.auto, { label: "Quote summary", style: { fontSize: 14 } }) : view(R.about, { fontSize: 14 })}
          </div>
          {R.stages.map((s) => (
            <div key={s.n} style={rowLine}>
              <span style={{ flex: "1 1 auto", minWidth: 0, display: "flex", flexDirection: "column", gap: ed ? 6 : 0 }}>
                {ed ? qt.field(s.title.key, s.title.auto, { label: `Release ${s.n} title`, style: { minHeight: 34, fontWeight: 700 } }) : view(s.title, { fontWeight: 700 })}
                {ed ? qt.field(s.detail.key, s.detail.auto, { label: `Release ${s.n} details`, style: { minHeight: 34, fontSize: 14 } }) : view(s.detail, { display: "block", fontSize: 14 })}
                {s.off > 0 && <span style={{ display: "block", fontSize: 13, color: "#C2457E" }}>{s.offText}</span>}
              </span>
              <span style={{ fontWeight: 600 }}>{money(s.amount)}</span>
            </div>
          ))}
          {R.orbit && (ed || R.orbit.text.trim()) && (
            <div style={rowLine}>
              <span style={{ flex: "1 1 auto", display: "inline-flex", gap: 6, alignItems: "baseline", minWidth: 0 }}><Star size={14} fill={ORBIT_COLOR} stroke="#1E1B2E" strokeWidth={4} />{ed ? qt.field("orbit", R.orbit.auto, { label: "Orbit line" }) : view(R.orbit)}</span>
              <span style={{ fontWeight: 600 }}>{money(x.orbit)}</span>
            </div>
          )}
          <div style={{ borderTop: "2px dashed #1E1B2E", paddingTop: 10, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span>{T.total}</span>
            <span className="disp" style={{ fontSize: 40, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{money(x.total)}</span>
          </div>
          <div className="stack" style={{ gap: 4, fontSize: 14 }}>
            {R.notes.map((n) => ed
              ? <div key={n.key}>{qt.field(n.key, n.auto, { label: n.key === "extra" ? "Extra line" : `Note: ${n.auto}`, placeholder: n.key === "extra" ? "Add a line of your own (optional)" : undefined, style: { fontSize: 14 } })}</div>
              : n.text.trim() && <div key={n.key} style={{ display: "flex", gap: 8 }}><span aria-hidden="true">✦</span><span style={{ whiteSpace: "pre-line" }}>{n.text}</span></div>)}
          </div>
        </aside>
        <div className="stack" style={{ gap: 8, padding: "4px 2px" }}>
          {qt.controls}
          <button type="button" className="small-btn small-btn--dark" onClick={save} disabled={busy || !dirty}>{dirty ? "Save rollout" : "Saved"}</button>
          <button type="button" className="small-btn small-btn--dark" onClick={downloadPdf} disabled={pdfBusy || ed}>{pdfBusy ? "Creating PDF…" : "Download PDF"}</button>
          <button type="button" className="small-btn" onClick={copyText}>{copied ? "Copied ✓" : `Copy for email (${L === "es" ? "Spanish" : "English"})`}</button>
          <button type="button" className="small-btn" onClick={toPayments} disabled={busy || dirty || x.total <= 0}>Add to payments, one per stage</button>
          {dirty && <div className="muted" style={{ fontSize: 13 }}>Save the rollout before adding it to payments.</div>}
          {savedAt && !dirty && <div className="muted" style={{ fontSize: 13 }}>Last saved {new Date(savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</div>}
        </div>
      </div>
    </div>
  );
}
