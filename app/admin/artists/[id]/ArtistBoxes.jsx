// The artist page overview: every subject in its own box, grouped, plus what needs attention.

const ICONS = {
  steps: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  next: "M5 12h14M13 6l6 6-6 6",
  road: "M5 21V4M5 4h12l-2.5 4L17 12H5",
  timeline: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  songs: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  pricing: "M3 12V4h8l10 10-8 8zM7.5 7.5h.01",
  payments: "M3 6h18v12H3zM3 10h18M7 15h4",
  notes: "M4 5h16v11H9l-5 4z",
  files: "M3 6h7l2 2h9v11H3z",
  details: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6",
  questionnaire: "M9 9a3 3 0 1 1 4 2.8c-.6.3-1 .9-1 1.6V14M12 18h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z",
  astro: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z",
  report: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7",
};

export function BoxIcon({ name, size = 38 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

function Box({ b }) {
  return (
    <a href={b.href} className="abox" style={{ background: b.bg }}>
      <div className="abox__top">
        <span className="abox__icon"><BoxIcon name={b.icon} /></span>
        {b.badge && <span className={b.need ? "abox__badge abox__badge--need" : "abox__badge"}>{b.badge}</span>}
      </div>
      <div className="abox__title">{b.title}</div>
      <div className="abox__sum">{b.summary}</div>
      <div className="abox__open">Open →</div>
    </a>
  );
}

export function NeedsToday({ items }) {
  return (
    <section className="needs" aria-labelledby="needs-title">
      <h2 id="needs-title" className="h2" style={{ margin: 0 }}>Needs you today</h2>
      {items.length ? (
        <div className="needs__list">
          {items.map((t) => (
            <a key={t.text} href={t.href} className="needs__item">{t.text} <b aria-hidden="true">→</b></a>
          ))}
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: 15 }}>Nothing urgent for this artist right now.</p>
      )}
    </section>
  );
}

export default function ArtistBoxes({ groups }) {
  return (
    <>
      {groups.map((g) => (
        <section key={g.title} className="agroup">
          <div className="agroup__head">
            <h2 className="agroup__title">{g.title}</h2>
            <span className="agroup__sub">{g.sub}</span>
          </div>
          <div className="aboxgrid">
            {g.boxes.map((b) => <Box key={b.title} b={b} />)}
          </div>
        </section>
      ))}
    </>
  );
}
