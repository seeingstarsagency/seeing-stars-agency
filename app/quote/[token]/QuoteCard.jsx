import { Star } from "../../components";
import { qtFor, money, groupLabels, snapNotes, snapSub, cardLook, extraLabel, extraMoney } from "../../../lib/quote-send";

// The quote as sent, same look as the admin quote box.
export default function QuoteCard({ snap, artistName }) {
  const L = snap.lang === "es" ? "es" : "en";
  const t = qtFor(snap);
  const look = cardLook(snap);
  return (
    <section className="panel stack" aria-label="Artist quote" style={{ background: look.bg, gap: 10, minWidth: 0 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <strong className="disp" style={{ fontSize: 22, lineHeight: 1.15 }}>Artist Quote - {artistName}</strong>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
          <Star size={22} fill={look.star} stroke="#1E1B2E" strokeWidth={4} />
          {snapSub(snap)}
        </span>
        {snap.release && <span style={{ fontSize: 14 }}>{snap.releaseLabel || "Release"}: {snap.release}</span>}
      </div>
      {snap.groups.map((g, j) => (
        <div key={j} style={{ display: "flex", flexDirection: "column", gap: 3, paddingBottom: 8, borderBottom: "1px solid rgba(30,27,46,.15)" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, fontWeight: 600, fontSize: 15, lineHeight: 1.35, fontVariantNumeric: "tabular-nums" }}>
            <span style={{ flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }}>{g.title}</span>
            <span style={{ flex: "0 0 auto", whiteSpace: "nowrap" }}>{money(g.amount)}</span>
          </div>
          {groupLabels(g, L).map((v, i) => (
            <div key={i} style={{ fontSize: 14, lineHeight: 1.4, paddingLeft: 18, position: "relative", whiteSpace: "pre-line" }}><span style={{ position: "absolute", left: 0 }}>✓</span>{v}</div>
          ))}
          {!g.areas.length && <div className="muted" style={{ fontSize: 14 }}>{t.nothing}</div>}
          {g.discountPct > 0 && <div style={{ fontSize: 13, color: "#C2457E" }}>{t.disc(g.discountPct)}</div>}
        </div>
      ))}
      {snap.extras.map((x) => (
        <div key={x.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 15, fontVariantNumeric: "tabular-nums" }}>
          <span>{extraLabel(x, t)}</span><span>{extraMoney(x)}</span>
        </div>
      ))}
      <div style={{ borderTop: "2px dashed #1E1B2E", paddingTop: 10, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span>{t.total}</span>
        <span className="disp" style={{ fontSize: 40, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{money(snap.total)}</span>
      </div>
      {snapNotes(snap).map((n) => n.key === "fees"
        ? <div key={n.key} className="muted" style={{ fontSize: 13, whiteSpace: "pre-line" }}>{n.text}</div>
        : <div key={n.key} style={{ fontSize: 14, display: "flex", gap: 8 }}><span aria-hidden="true">✦</span><span style={{ whiteSpace: "pre-line" }}>{n.text}</span></div>)}
    </section>
  );
}
