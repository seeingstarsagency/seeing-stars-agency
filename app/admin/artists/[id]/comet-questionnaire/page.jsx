import { notFound } from "next/navigation";
import { AdminShell, requireAdminPage, OK_MSG } from "../../../shell";
import { AnswersList } from "../../../../form-fields";
import { fmtDate } from "../../../../ui";
import PendingSubmit from "../../../PendingSubmit";
import ConfirmSubmit from "../../../ConfirmSubmit";
import { COMET_TEMPLATES, FIELD_TYPES, cometSections } from "../../../../../lib/comet-questions";
import { answerLabel } from "../../../../../lib/questions";
import { startCometForm, saveCometForm, deleteCometForm } from "../../../comet-q-actions";

export const metadata = { title: "Comet questionnaire | Seeing Stars Agency" };
export const dynamic = "force-dynamic";

const KIND_TEXT = {
  mini: "The basics: the song, which platforms, how they like to film and how often they can post. About 12 questions.",
  full: "Everything in Mini, plus their target market, how they want to come across on camera, and the plan. About 24 questions.",
};

// The artist's Comet questionnaire: pick Mini or Full, edit the questions, send it, read the answers.
export default async function CometQuestionnaire({ params, searchParams }) {
  const { supabase } = await requireAdminPage();
  const { id } = await params;
  const sp = await searchParams;
  const { data: artist } = await supabase.from("artists").select("id, name, email, lang, comet_form").eq("id", id).maybeSingle();
  if (!artist) notFound();
  const form = artist.comet_form;
  const hidden = <input type="hidden" name="artist_id" value={artist.id} />;
  const status = !form
    ? "Not started"
    : form.answered_at
      ? `Answered on ${fmtDate(form.answered_at, "en")}`
      : form.sent_at
        ? `Sent on ${fmtDate(form.sent_at, "en")}, waiting for their answers`
        : "Draft, not sent yet";

  const starter = (label) => (
    <div className="aboxgrid">
      {Object.entries(COMET_TEMPLATES).map(([k, t]) => (
        <form key={k} action={startCometForm} className="panel stack" style={{ gap: 10, background: k === "full" ? "#E6EEFA" : "#FFF6D6" }}>
          {hidden}
          <input type="hidden" name="kind" value={k} />
          <h2 className="h2" style={{ fontSize: 24, margin: 0 }}>{t.name}</h2>
          <p style={{ margin: 0, fontSize: 15 }}>{KIND_TEXT[k]}</p>
          <label className="paydate">Language
            <select name="lang" className="select-sm" defaultValue={artist.lang}>
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </label>
          {form ? (
            <ConfirmSubmit className="btn btn--dark btn--sm" message={`Start over with ${t.name}? Your edits${form.answered_at ? " and the artist's answers" : ""} will be replaced.`}>{label} {t.name}</ConfirmSubmit>
          ) : (
            <PendingSubmit className="btn btn--dark btn--sm" pendingText="Creating…">{label} {t.name}</PendingSubmit>
          )}
        </form>
      ))}
    </div>
  );

  return (
    <AdminShell>
      <a href={`/admin/artists/${artist.id}`}>← Back to {artist.name}</a>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          <div className="kicker">{artist.name}</div>
          <h1 className="h1">Comet questionnaire</h1>
          <p style={{ margin: 0, fontSize: 15 }}>
            {form ? <><strong>{COMET_TEMPLATES[form.kind]?.name}</strong> · {form.lang === "es" ? "Español" : "English"} · {status}</> : "Content questions for Comet artists. Pick a version, edit it, then send it."}
          </p>
        </div>
        {form && <a href={`/dashboard/comet?artist=${artist.id}`} className="small-btn" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>See what the artist sees</a>}
      </div>
      {sp?.ok && OK_MSG[sp.ok] && <div className="alert alert--ok" role="status">{OK_MSG[sp.ok]}</div>}

      {!form && starter("Start with")}

      {form?.answered_at && (
        <section className="panel">
          <h2 className="h2">Their answers</h2>
          <AnswersList sections={cometSections(form)} answers={form.answers || {}} lang="en" answerLabel={answerLabel} />
        </section>
      )}

      {form && (
        <details className="panel cq" open={!form.answered_at}>
          <summary className="h2" style={{ cursor: "pointer" }}>{form.answered_at ? "The questions" : "Edit the questions"}</summary>
          <p style={{ margin: "10px 0 18px", fontSize: 15 }}>
            Change the wording, the answer type or the choices (one per line), remove questions, or add your own at the end of each part. The artist sees it exactly as written here.
            {form.sent_at && !form.answered_at && " It's already sent: changes show up for the artist right away."}
          </p>
          <form action={saveCometForm} className="stack" style={{ gap: 20 }}>
            {hidden}
            {form.sections.map((s, i) => (
              <fieldset key={s.key} className="cq__section">
                <legend><input name={`s${i}_title`} className="input cq__title" defaultValue={s.title} aria-label="Part title" /></legend>
                {s.fields.map((f, j) => {
                  const p = `s${i}_f${j}_`;
                  return (
                    <div key={f.name} className="cq__row">
                      <span className="cq__n">{j + 1}</span>
                      <textarea name={`${p}label`} className="input cq__label" defaultValue={f.label} rows={2} aria-label="Question" />
                      <select name={`${p}type`} className="select-sm" defaultValue={f.type} aria-label="Answer type">
                        {FIELD_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                      <textarea name={`${p}options`} className="input cq__opts" defaultValue={f.options.join("\n")} rows={Math.min(Math.max(f.options.length, 2), 6)} placeholder="Choices, one per line (only for Pick one / Pick any)" aria-label="Choices" />
                      <label className="roadedit__rm"><input type="checkbox" name={`${p}remove`} /> Remove</label>
                    </div>
                  );
                })}
                <div className="cq__row cq__row--new">
                  <span className="cq__n">+</span>
                  <textarea name={`s${i}_new_label`} className="input cq__label" rows={2} placeholder="Add a question to this part" aria-label="New question" />
                  <select name={`s${i}_new_type`} className="select-sm" defaultValue="text" aria-label="Answer type">
                    {FIELD_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <textarea name={`s${i}_new_options`} className="input cq__opts" rows={2} placeholder="Choices, one per line" aria-label="Choices" />
                  <span />
                </div>
              </fieldset>
            ))}
            <div className="inline">
              <PendingSubmit className="btn btn--sm" pendingText="Saving…">Save changes</PendingSubmit>
              {!form.sent_at && (
                <button type="submit" name="then" value="send" className="btn btn--dark btn--sm">Save and send to {artist.name}</button>
              )}
            </div>
            {!form.sent_at && (
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Sending shows it on their dashboard{artist.email ? ` and emails ${artist.email} a link` : " (no email on file, so no email goes out)"}.
              </p>
            )}
          </form>
        </details>
      )}

      {form && (
        <details className="panel">
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Start over or remove</summary>
          <div className="stack" style={{ marginTop: 14 }}>
            {starter("Start over with")}
            <form action={deleteCometForm}>
              {hidden}
              <ConfirmSubmit className="small-btn small-btn--danger" message="Remove this questionnaire? The artist won't see it anymore, and any answers are deleted.">Remove the questionnaire</ConfirmSubmit>
            </form>
          </div>
        </details>
      )}
    </AdminShell>
  );
}
