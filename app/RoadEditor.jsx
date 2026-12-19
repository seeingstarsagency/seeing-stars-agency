// Editor for a song's "Road to release day": the release date, each milestone's date, name, tip and
// whether it's done, plus extra milestones. Used by the admin (Road to Release box) and by the artist
// (Edit, in their dashboard popup). Both save to the same road_items rows.
import PendingSubmit from "./admin/PendingSubmit";
import ConfirmSubmit from "./admin/ConfirmSubmit";
import { saveRoadmap, resetRoadmap } from "./roadmap-actions";

export default function RoadEditor({ items, releaseDate, artistId, songId, back, lang, t }) {
  const pick = (o) => (lang === "es" ? o.es : o.en);
  const hidden = (
    <>
      {artistId && <input type="hidden" name="artist_id" value={artistId} />}
      <input type="hidden" name="song_id" value={songId || ""} />
      <input type="hidden" name="back" value={back} />
    </>
  );
  const rows = items.filter((m) => !m.release);
  const edited = items.some((m) => m.by);

  return (
    <div className="roadedit">
      <form action={saveRoadmap} className="stack">
        {hidden}
        <input type="hidden" name="old_release" value={releaseDate || ""} />
        <input type="hidden" name="n" value={rows.length} />
        <label className="roadedit__release">{t.release}
          <input name="release_date" type="date" className="input" defaultValue={releaseDate || ""} />
        </label>
        {!releaseDate && <p style={{ margin: 0, fontSize: 15 }}>{t.noDate}</p>}

        {rows.length > 0 && (
          <div className="roadedit__list">
            <div className="roadedit__row roadedit__row--head" aria-hidden="true">
              <span>{t.date}</span><span>{t.name}</span><span>{t.tip}</span><span>{t.done}</span><span></span>
            </div>
            {rows.map((m, i) => (
              <div key={m.key} className={`roadedit__row${m.hidden ? " roadedit__row--off" : ""}`}>
                <input type="hidden" name={`key_${i}`} value={m.custom ? `custom:${m.id}` : m.key} />
                <input name={`date_${i}`} type="date" className="input" defaultValue={m.date} aria-label={t.date} required />
                <input name={`title_${i}`} className="input" defaultValue={pick(m)} aria-label={t.name} required maxLength={160} />
                <input name={`tip_${i}`} className="input" defaultValue={pick(m.tip)} aria-label={t.tip} maxLength={300} />
                <select name={`done_${i}`} className="select-sm" defaultValue={m.done === null ? "auto" : m.done ? "yes" : "no"} aria-label={t.done}>
                  {!m.custom && m.steps.length > 0 && <option value="auto">{t.auto}</option>}
                  <option value="yes">{t.yes}</option>
                  <option value="no">{t.no}</option>
                </select>
                <label className="roadedit__rm"><input type="checkbox" name={`remove_${i}`} defaultChecked={m.hidden} /> {t.remove}</label>
              </div>
            ))}
          </div>
        )}

        {releaseDate && <fieldset className="roadedit__new">
          <legend>{t.add}</legend>
          <div className="inline">
            <input name="new_date" type="date" className="input" aria-label={t.date} />
            <input name="new_title" className="input" placeholder={t.name} aria-label={t.name} maxLength={160} style={{ flex: "2 1 200px" }} />
            <input name="new_tip" className="input" placeholder={t.tipPh} aria-label={t.tip} maxLength={300} style={{ flex: "2 1 200px" }} />
          </div>
        </fieldset>}
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t.help}</p>
        <PendingSubmit className="btn btn--dark btn--sm" pendingText={t.saving} style={{ alignSelf: "flex-start" }}>{t.save}</PendingSubmit>
      </form>
      {edited && (
        <form action={resetRoadmap} style={{ marginTop: 12 }}>
          {hidden}
          <ConfirmSubmit className="small-btn" message={t.resetConfirm}>{t.reset}</ConfirmSubmit>
        </form>
      )}
    </div>
  );
}
