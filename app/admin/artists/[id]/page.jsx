import PendingSubmit from "../../PendingSubmit";
import ConfirmSubmit from "../../ConfirmSubmit";
import { notFound } from "next/navigation";
import { AdminShell, requireAdminPage, OK_MSG } from "../../shell";
import { loadArtist } from "../../../../lib/artist-data";
import { PACKAGES, PACKAGE_OPTIONS, planPackages, STATUS, SONG_PILLARS, rowsInPlan, summarize, stepPackage } from "../../../../lib/steps";
import { ensureSteps } from "../../../../lib/steps-db";
import { songScope } from "../../../../lib/song-scope";
import { ProgressSummary, StepsTable } from "../../../progress";
import { fmtDate } from "../../../ui";
import UploadForm from "./UploadForm";
import PriceCalculator from "./PriceCalculator";
import ArtistAgreement from "./ArtistAgreement";
import ArtistBoxes, { BoxIcon, NeedsToday } from "./ArtistBoxes";
import HashToView from "./HashToView";
import RoadEditor from "../../../RoadEditor";
import Roadmap from "../../../Roadmap";
import { buildRoadmap } from "../../../../lib/roadmap";
import { startingQuote, normalizeQuote } from "../../../../lib/pricing";
import SongPicker from "../../../SongPicker";
import PhotoUpload from "../../../PhotoUpload";
import { browserConfig } from "../../../../lib/env";
import { appleArtistIdFromUrl, searchAppleArtists } from "../../../../lib/apple-music";
import { spotifyArtistIdFromUrl, searchSpotifyArtists } from "../../../../lib/spotify";
import { spotifyConfigured } from "../../../../lib/env";
import {
  updateArtist, updateSteps, addNextStep, toggleNextStep, addNote, addMilestone,
  toggleMilestone, deleteItem, resendInvite, addSong, importAppleSongs, importSpotifySongs, toggleProjectSong,
  addPayment, togglePayment, setPaymentDate, addProjectSong, updateSong, startNewQuote,
} from "../../actions";

function Del({ artistId, table, id }) {
  return (
    <form action={deleteItem}>
      <input type="hidden" name="artist_id" value={artistId} />
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="small-btn small-btn--danger" aria-label="Delete">Delete</button>
    </form>
  );
}

export const dynamic = "force-dynamic";

const ROAD_T = {
  release: "Release date", noDate: "Add a release date and save to see the suggested deadlines.",
  date: "Date", name: "Milestone", tip: "Tip", done: "Done?", remove: "Remove",
  auto: "When its steps are done", yes: "Done", no: "Not done",
  add: "Add a milestone", tipPh: "Tip (optional)",
  help: "Dates you don't change keep moving with the release date. Removed milestones stay here: untick them to bring them back.",
  save: "Save", saving: "Saving…",
  reset: "Go back to the suggested dates", resetConfirm: "Remove every change to this song's Road to Release (yours and the artist's)?",
};
const ROAD_LABELS = {
  here: "Today", daysLeft: (n) => (n === 1 ? "1 day left" : `${n} days left`), lateBy: (n) => (n === 1 ? "1 day late" : `${n} days late`),
  dueToday: "Due today", doneTag: "Done ✓", today: "It's today!", released: "Out now", releaseDay: "Release day",
  weeksBefore: (d) => (d === 7 ? "1 week before" : d % 7 === 0 ? `${d / 7} weeks before` : `${d} days before`),
  weekAfter: (d) => (d === 7 ? "1 week after" : `${d} days after`),
  editedBy: (by) => (by === "artist" ? "Edited by the artist" : "Edited by you"),
};

export default async function ArtistAdmin({ params, searchParams }) {
  const { supabase } = await requireAdminPage();
  const { id } = await params;
  const sp = await searchParams;
  // Packages gain steps over time: make sure this artist has a row for every one (no-op when nothing is missing).
  await ensureSteps(supabase, id, null);
  const { data: projectSongs } = await supabase.from("songs").select("id").eq("artist_id", id).eq("is_project", true);
  for (const p of projectSongs || []) await ensureSteps(supabase, id, p.id);
  const data = await loadArtist(supabase, id);
  if (!data) notFound();
  const { artist, rows, next, notes, milestones, files, songs, photoUrl, payments, road: roadEdits } = data;
  const money = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const owed = payments.filter((p) => p.status !== "paid").reduce((a, p) => a + Number(p.amount), 0);
  const hidden = <input type="hidden" name="artist_id" value={artist.id} />;
  // Launchpad price calculator: the saved quote, or a first version built from the checklist.
  const { data: savedQuote } = await supabase.from("artist_quotes").select("data, updated_at, token, sent_at, expires_at, accepted_at, accepted_name, accepted_choice, agreement_path, history").eq("artist_id", id).maybeSingle();
  const { projects, current: song, songRows, artistRows, allRows } = songScope(artist, songs, rows, sp?.song);
  const statusSelect = (r) => (
    <select name={`status_${r.id}`} defaultValue={r.status} className="select-sm" aria-label="Status">
      {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.en}</option>)}
    </select>
  );

  // Song import: the linked artist on each platform, or search results to pick from.
  const spOn = spotifyConfigured();
  const appleId = artist.apple_artist_id || appleArtistIdFromUrl(artist.intake_answers?.apple_url);
  const spotifyId = artist.spotify_artist_id || spotifyArtistIdFromUrl(artist.intake_answers?.spotify_url);
  const amSearch = typeof sp?.am_search === "string" ? sp.am_search.trim() : "";
  const spSearch = typeof sp?.sp_search === "string" ? sp.sp_search.trim() : "";
  let amResults = null;
  let spResults = null;
  if (amSearch) {
    try { amResults = await searchAppleArtists(amSearch); } catch { amResults = []; }
  }
  if (spSearch && spOn) {
    try { spResults = await searchSpotifyArtists(spSearch); } catch { spResults = []; }
  }
  const sources = [
    { key: "spotify", label: "Spotify", on: spOn, id: spotifyId, idField: "spotify_artist_id", searchParam: "sp_search", search: spSearch, results: spResults, action: importSpotifySongs, link: (x) => `https://open.spotify.com/artist/${x}` },
    { key: "apple", label: "Apple Music", on: true, id: appleId, idField: "apple_artist_id", searchParam: "am_search", search: amSearch, results: amResults, action: importAppleSongs, link: (x) => `https://music.apple.com/artist/${x}` },
  ];

  // ---------- Which box is open (?view=) and the summaries shown on each box ----------
  const base = `/admin/artists/${artist.id}`;
  const VIEWS = ["steps", "road", "next", "songs", "timeline", "pricing", "payments", "notes", "files", "details"];
  const view = VIEWS.includes(sp?.view) ? sp.view : null;
  const open = (v, extra = "") => `${base}?view=${v}${extra}`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  const stepSum = summarize(rowsInPlan(allRows, artist.packages, artist.monthly_member));
  const nextUs = next.filter((n) => !n.done && n.owner !== "artist").length;
  const nextArtist = next.filter((n) => !n.done && n.owner === "artist").length;
  const unpaid = payments.filter((p) => p.status !== "paid").length;
  const todayIso = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const upcoming = milestones.find((m) => !m.done && m.happens_on >= todayIso);
  const quoteBadge = savedQuote?.accepted_at ? "Accepted" : savedQuote?.sent_at ? "Quote sent" : savedQuote ? "Draft saved" : "Not started";
  const launchpadIntake = !(artist.packages || []).length || artist.packages.includes("Launchpad");
  const intakePending = launchpadIntake && !artist.intake_done_at;
  const cq = artist.comet_form;
  const cqBadge = !cq ? (planPackages(artist.packages).includes("Comet") ? "Not sent yet" : null) : cq.answered_at ? "Answered" : cq.sent_at ? "Sent, waiting" : "Draft";
  // Road to release day for the song picked in Steps (or the artist's own release date).
  const roadDate = song ? song.release_date : artist.release_date;
  const roadItems = buildRoadmap(roadDate, songRows, todayIso, roadEdits.filter((e) => (e.song_id || null) === (song?.id || null)));
  const roadNext = roadItems.find((m) => !m.hidden && !m.release && m.status !== "done");

  const needs = [];
  if (unpaid) needs.push({ text: `${plural(unpaid, "payment", "payments")} not received yet`, href: open("payments") });
  if (nextUs) needs.push({ text: `${plural(nextUs, "next step is", "next steps are")} on us`, href: open("next") });
  if (artist.user_id && intakePending) needs.push({ text: "Questionnaire still pending", href: `${base}/questionnaire` });
  if (!artist.email) needs.push({ text: "Email missing, needed for the invitation", href: open("details") });

  const groups = [
    { title: "The release", sub: "What we are doing for their music", boxes: [
      { title: "Steps", icon: "steps", bg: "#E8F3EA", href: open("steps"), badge: `${stepSum.now} of ${stepSum.total} done`,
        summary: projects.length ? `Checklist for each song and for the artist. ${plural(projects.length, "song", "songs")} in progress.` : "Checklist for the artist. Open it to add a song to work on, released or not." },
      { title: "Road to Release", icon: "road", bg: "#FCE4EF", href: open("road", song ? `&song=${song.id}` : ""),
        badge: !roadDate ? "No release date" : roadNext ? `Next: ${fmtDate(roadNext.date, "en")}` : "All done",
        summary: "Deadlines leading up to release day. You and the artist can edit them." },
      { title: "Next steps", icon: "next", bg: "#FFF6D6", href: open("next"), need: nextUs > 0,
        badge: nextUs ? `${nextUs} on us` : nextArtist ? `${nextArtist} on the artist` : "All done",
        summary: "Short to-do list, ours and the artist’s." },
      { title: "Songs", icon: "songs", bg: "#E3F1F8", href: open("songs"), badge: plural(songs.length, "song", "songs"),
        summary: "Their songs, imported from Spotify or Apple Music." },
      { title: "Timeline", icon: "timeline", bg: "#E4EAF7", href: open("timeline"),
        badge: upcoming ? `Next: ${fmtDate(upcoming.happens_on, "en")}` : plural(milestones.length, "date", "dates"),
        summary: "Key dates, like the release day." },
    ] },
    { title: "Money", sub: "Quote and payments", boxes: [
      { title: "Launchpad Price", icon: "pricing", bg: "#FCE4EF", href: open("pricing"), badge: quoteBadge,
        summary: "Their Launchpad quote and the agreement." },
      { title: "Comet price", icon: "pricing", bg: "#E6EEFA", href: `${base}/comet`,
        badge: artist.comet_quote?.prices ? `${money(Number(artist.comet_quote.total) || 0)} saved` : artist.comet_quote?.rollout ? "Rollout saved" : planPackages(artist.packages).includes("Comet") ? "In their package" : null,
        summary: "Comet quote for one release, or a full rollout." },
      { title: "Astro price", icon: "pricing", bg: "#FFF6D6", href: `${base}/astro/price`,
        badge: artist.astro_quote ? `${money(Number(artist.astro_quote.total) || 0)} saved` : (artist.packages || []).includes("Astro") ? "In their package" : null,
        summary: "Astro quote for the artist's brand." },
      { title: "Payments", icon: "payments", bg: "#FCE4EF", href: open("payments"), need: unpaid > 0,
        badge: unpaid ? `${unpaid} not paid` : payments.length ? "All paid" : "None yet",
        summary: unpaid ? `Still to pay: ${money(owed)}` : "What they owe and what is paid." },
    ] },
    { title: "Talking with the artist", sub: "What they see in their dashboard", boxes: [
      { title: "Notes", icon: "notes", bg: "#F1EEFA", href: open("notes"), badge: plural(notes.length, "note", "notes"),
        summary: "Messages the artist sees in their dashboard." },
      { title: "Files", icon: "files", bg: "#F1EEFA", href: open("files"), badge: plural(files.length, "file", "files"),
        summary: "Documents and files shared with them." },
    ] },
    { title: "Profile and brand", sub: "Who the artist is", boxes: [
      { title: "Artist details", icon: "details", bg: "#F1EFEA", href: open("details"), need: !artist.email,
        badge: artist.email ? "Complete" : "Email missing",
        summary: "Name, email, language, packages and invitation." },
      { title: "Launchpad questionnaire", icon: "questionnaire", bg: "#E3F1F8", href: `${base}/questionnaire`,
        need: !!artist.user_id && intakePending, badge: intakePending ? "Pending" : artist.intake_done_at ? "Done" : "Not needed",
        summary: "Their answers from the start." },
      { title: "Comet questionnaire", icon: "questionnaire", bg: "#E6EEFA", href: `${base}/comet-questionnaire`, badge: cqBadge,
        summary: "Content questions, Mini or Full. Edit them, then send." },
      { title: "Astro · Brandbook", icon: "astro", bg: "#FFF6D6", href: `${base}/astro`, badge: (artist.packages || []).includes("Astro") ? "In their package" : null,
        summary: "Artist DNA, voice guide, visuals, bios and EPK." },
      { title: "Final report", icon: "report", bg: "#F1EFEA", href: `/report?artist=${artist.id}`, badge: null,
        summary: "Summary of everything we did together." },
    ] },
  ];
  // Steps: one tab per package the artist bought (all four if none is set yet).
  const pkgTabs = (artist.packages || []).length ? PACKAGES.filter((k) => planPackages(artist.packages).includes(k)) : PACKAGES;
  const pkgTab = pkgTabs.includes(sp?.pkg) ? sp.pkg : pkgTabs[0];
  const songTab = pkgTab === "Launchpad" || pkgTab === "Comet";
  const inTab = (r) => stepPackage(r.step_key) === pkgTab;
  const tabSongRows = songRows.filter(inTab);
  const tabArtistRows = artistRows.filter((r) => inTab(r) && !(pkgTab === "Launchpad" && tabSongRows.some((x) => x.id === r.id)));
  const PKG_LEAD = {
    Launchpad: "Everything a release needs: essentials, rights, distribution and memberships.",
    Astro: "Branding: name, logo, look, photos, bio and EPK.",
    Comet: "Content and campaign for each song.",
    Orbit: "Monthly guidance: plans, metrics, opportunities and booking.",
  };
  const TITLES = { steps: "Steps", road: "Road to Release", next: "Next steps", songs: "Songs", timeline: "Timeline", pricing: "Launchpad price", payments: "Payments", notes: "Notes for the artist", files: "Files", details: "Artist details" };

  return (
    <AdminShell>
      <HashToView base={base} />
      {view ? <a href={base}>← Back to {artist.name}</a> : <a href="/admin">← All artists</a>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
          {view ? (
            <span className="abox__icon abox__icon--lg"><BoxIcon name={view} size={44} /></span>
          ) : (
            <PhotoUpload artistId={artist.id} sb={browserConfig()} photoUrl={photoUrl} name={artist.name} label="Change photo" busyLabel="Uploading…" errorLabel="Could not upload the photo (images up to 10 MB)." size={96} />
          )}
          <div>
            <div className="kicker">{view ? artist.name : artist.email || "No email yet"}</div>
            <h1 className="h1">{view ? TITLES[view] : artist.name}</h1>
            {!view && <p className="lead">{(artist.packages || []).join(" + ") || "No package yet"} · {artist.user_id ? "Has an account" : "No account yet"} · Language: {artist.lang.toUpperCase()}</p>}
          </div>
        </div>
        <div className="inline">
          <a href={`/dashboard?artist=${artist.id}`} className="small-btn" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>View their dashboard</a>
          {!view && <a href={`/report?artist=${artist.id}`} className="small-btn small-btn--dark" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Final report</a>}
        </div>
      </div>
      {sp?.ok && OK_MSG[sp.ok] && <div className="alert alert--ok" role="status">{OK_MSG[sp.ok]}</div>}

      {!view && (
        <>
          <NeedsToday items={needs} />
          <ArtistBoxes groups={groups} />
        </>
      )}

      {view === "steps" && (
        <>
          <ProgressSummary
            rows={rowsInPlan(allRows, artist.packages, artist.monthly_member)}
            lang="en"
            id="progress"
            aside={songTab && projects.length > 0 && (
              <div className="stepsong">
                <SongPicker
                  songs={projects.map((p) => ({ id: p.id, title: !p.release_date || p.release_date > todayIso ? `${p.title} · unreleased` : p.title, open: true }))}
                  value={song?.id}
                  base={open("steps", `&pkg=${pkgTab}`)}
                  label="Song"
                  lockedNote=""
                  chooseLabel="Choose a song"
                />
              </div>
            )}
          />

          <nav className="pkgtabs" aria-label="Packages">
            {pkgTabs.map((k) => (
              <a key={k} href={open("steps", `&pkg=${k}${song ? `&song=${song.id}` : ""}`)} className={k === pkgTab ? "pkgtab pkgtab--on" : "pkgtab"} aria-current={k === pkgTab ? "page" : undefined}>{k}</a>
            ))}
          </nav>
          {!(artist.packages || []).length && (
            <p style={{ margin: 0, fontSize: 15 }}>No package chosen yet, so all four are shown. Pick the packages in <a href={open("details")}>Artist details</a> to show only theirs.</p>
          )}

          {songTab && (
            <section className="panel panel--yellow" aria-labelledby="addsong-title">
              <h2 className="h2" id="addsong-title">Add a song to work on</h2>
              <p style={{ margin: "0 0 12px", fontSize: 15 }}>For songs that aren&apos;t out yet too. The song gets its own steps, and you can pick it in the Song menu.</p>
              <form action={addProjectSong} className="inline">
                {hidden}
                <input type="hidden" name="pkg" value={pkgTab} />
                <input name="title" className="input" placeholder="Song title" aria-label="Song title" required style={{ flex: "2 1 240px" }} />
                <label className="paydate">Planned release <span className="muted" style={{ fontWeight: 400 }}>(optional)</span>
                  <input name="release_date" type="date" className="input" />
                </label>
                <PendingSubmit className="btn btn--dark btn--sm" pendingText="Adding…">Add song</PendingSubmit>
              </form>
            </section>
          )}

          {songTab && song && (
            <div className="songbar">
              <span style={{ fontSize: 15, flex: "1 1 220px" }}>Working on: <strong>{song.title}</strong>{(!song.release_date || song.release_date > todayIso) ? " · unreleased" : ""}{song.release_date ? ` · ${fmtDate(song.release_date, "en")}` : ""}</span>
              <details className="songedit">
                <summary className="small-btn">Edit</summary>
                <form action={updateSong} className="inline" style={{ marginTop: 10 }}>
                  {hidden}
                  <input type="hidden" name="song_id" value={song.id} />
                  <input type="hidden" name="pkg" value={pkgTab} />
                  <input name="title" className="input" defaultValue={song.title} aria-label="Song title" required style={{ flex: "2 1 220px" }} />
                  <label className="paydate">Release date
                    <input name="release_date" type="date" className="input" defaultValue={song.release_date || ""} />
                  </label>
                  <PendingSubmit className="small-btn small-btn--dark" pendingText="Saving…">Save</PendingSubmit>
                </form>
              </details>
              <form action={deleteItem}>
                <input type="hidden" name="artist_id" value={artist.id} />
                <input type="hidden" name="table" value="songs" />
                <input type="hidden" name="id" value={song.id} />
                <input type="hidden" name="back" value={`steps:${pkgTab}`} />
                <ConfirmSubmit className="small-btn small-btn--danger" message={`Delete "${song.title}" from ${artist.name}? Its steps are deleted too. This can't be undone.`}>Delete this song</ConfirmSubmit>
              </form>
            </div>
          )}

          <section className="panel" id="steps">
            <div className="steps__head">
              <div>
                <h2 className="h2">{pkgTab} steps</h2>
                <p style={{ margin: 0, fontSize: 15 }}>{PKG_LEAD[pkgTab]} Change the status and click "Save steps". Marking "Done together" saves the date for the report.</p>
              </div>
            </div>
            <form action={updateSteps} className="stack">
              {hidden}
              <input type="hidden" name="song" value={song?.id || ""} />
              <input type="hidden" name="pkg" value={pkgTab} />
              {songTab && (
                <>
                  <h3 className="h3" style={{ margin: "4px 0 0" }}>{song ? `Song · ${song.title}` : "Song steps"}</h3>
                  {tabSongRows.length ? (
                    <StepsTable rows={tabSongRows} lang="en" pillars={SONG_PILLARS} renderStatus={statusSelect} />
                  ) : (
                    <p style={{ margin: 0, fontSize: 15 }}>No song to work on yet. Add one above, or in <a href={open("songs")}>Songs</a> mark a song as &ldquo;Agency project&rdquo;.</p>
                  )}
                </>
              )}
              {tabArtistRows.length > 0 && (
                <>
                  {songTab && <h3 className="h3" style={{ margin: "12px 0 0" }}>Once per artist</h3>}
                  <StepsTable rows={tabArtistRows} lang="en" pillars={["essentials", "membership", "brand", "orbit"]} renderStatus={statusSelect} />
                </>
              )}
              <button type="submit" className="btn btn--dark btn--sm" style={{ alignSelf: "flex-start" }}>Save steps</button>
            </form>
          </section>
        </>
      )}

      {view === "road" && (
        <>
          {projects.length > 0 && (
            <div className="stepsong" style={{ maxWidth: 420 }}>
              <SongPicker
                songs={projects.map((p) => ({ id: p.id, title: !p.release_date || p.release_date > todayIso ? `${p.title} · unreleased` : p.title, open: true }))}
                value={song?.id}
                base={open("road")}
                label="Song"
                lockedNote=""
                chooseLabel="Choose a song"
              />
            </div>
          )}
          <section className="panel" id="road-edit">
            <h2 className="h2">Edit the dates{song ? ` · ${song.title}` : ""}</h2>
            <p style={{ margin: "0 0 14px", fontSize: 15 }}>
              Change any date, name or tip, mark a milestone as done, remove it, or add your own. Click &ldquo;Save&rdquo; and the artist sees the changes in their dashboard (they can edit them too).
              {!projects.length && <> No song to work on yet, so this uses the artist&apos;s release date. Add a song in <a href={open("steps")}>Steps</a> to plan one per song.</>}
            </p>
            <RoadEditor
              items={roadItems}
              releaseDate={roadDate}
              artistId={artist.id}
              songId={song?.id}
              back={open("road", song ? `&song=${song.id}` : "")}
              lang="en"
              t={ROAD_T}
            />
          </section>
          {roadItems.length > 0 && (
            <section className="panel road-panel" style={{ background: "#fff" }}>
              <div className="kicker">What the artist sees</div>
              <h2 className="h2 road-panel__title">Road to Release Day</h2>
              <Roadmap items={roadItems} lang="en" labels={ROAD_LABELS} />
            </section>
          )}
        </>
      )}

      {view === "next" && (
        <section className="panel panel--yellow" id="next">
          <p style={{ margin: 0, fontSize: 15 }}>Tick a step when it&apos;s done. &ldquo;Us&rdquo; is the agency; &ldquo;Artist&rdquo; is something we&apos;re waiting on from them.</p>
          <ul className="checks" style={{ margin: "12px 0 16px" }}>
            {next.map((n) => (
              <li key={n.id} style={{ alignItems: "center" }}>
                <form action={toggleNextStep}>
                  {hidden}
                  <input type="hidden" name="id" value={n.id} />
                  <input type="hidden" name="done" value={String(!n.done)} />
                  <button type="submit" className="box" aria-label={n.done ? "Mark pending" : "Mark done"} style={{ cursor: "pointer", background: n.done ? "#F2C94C" : "#fff" }}>{n.done ? "✓" : ""}</button>
                </form>
                <span style={{ flexGrow: 1, textDecoration: n.done ? "line-through" : "none" }}><strong>{n.owner === "artist" ? "Artist:" : "Us:"}</strong> {n.body}</span>
                <Del artistId={artist.id} table="next_steps" id={n.id} />
              </li>
            ))}
          </ul>
          <form action={addNextStep} className="inline">
            {hidden}
            <select name="owner" className="select-sm" aria-label="Who">
              <option value="agency">Us</option>
              <option value="artist">Artist</option>
            </select>
            <input name="body" className="input" placeholder="New step…" aria-label="New step" required />
            <button type="submit" className="small-btn small-btn--dark">Add</button>
          </form>
        </section>
      )}

      {view === "files" && (
        <section className="panel panel--pink" id="files">
          <ul className="filelist" style={{ margin: "0 0 16px" }}>
            {files.map((f) => (
              <li key={f.id}>
                <a href={`/files/${f.id}`}>{f.name}</a>
                <Del artistId={artist.id} table="artist_files" id={f.id} />
              </li>
            ))}
          </ul>
          {!files.length && <p style={{ margin: "0 0 16px", fontSize: 15 }}>No files yet.</p>}
          <UploadForm artistId={artist.id} sb={browserConfig()} />
        </section>
      )}

      {view === "pricing" && (
        <section className="panel" id="pricing">
          <p style={{ margin: "0 0 16px", fontSize: 15 }}>
            Only you see this. Untick what the artist already has (the first version already leaves out what their checklist marks as done), add their songs and save. Each artist keeps their own quote.
          </p>
          <PriceCalculator
            artistId={artist.id}
            artistName={artist.name}
            hasEmail={!!artist.email}
            sent={savedQuote?.sent_at ? { sentAt: savedQuote.sent_at, expiresAt: savedQuote.expires_at, acceptedAt: savedQuote.accepted_at, acceptedName: savedQuote.accepted_name, acceptedChoice: savedQuote.accepted_choice, link: savedQuote.token ? `/quote/${savedQuote.token}` : null } : null}
            initial={normalizeQuote(savedQuote?.data, startingQuote(projects, rows))}
            savedAt={savedQuote?.updated_at || null}
            saved={!!savedQuote}
            lang={artist.lang}
          />
          <ArtistAgreement
            artistId={artist.id}
            artistName={artist.name}
            current={!!savedQuote?.agreement_path}
            saved={!!savedQuote}
            accepted={!!savedQuote?.accepted_at}
            sb={browserConfig()}
          />
        </section>
      )}
      {view === "pricing" && savedQuote?.accepted_at && (
        <section className="panel panel--yellow">
          <h2 className="h2">Doing a new Launchpad with {artist.name}?</h2>
          <p style={{ margin: "0 0 12px", fontSize: 15 }}>
            Start a new quote to replace this one. The accepted quote moves to &ldquo;Past quotes&rdquo; below, and its payments stay as they are.
            The new quote starts from their current songs and checklist, with the same prices. Then save it and send it like the first one.
          </p>
          <form action={startNewQuote}>
            {hidden}
            <ConfirmSubmit className="btn btn--dark btn--sm" message={`Start a new Launchpad quote for ${artist.name}? The accepted one moves to Past quotes.`}>Start a new quote</ConfirmSubmit>
          </form>
        </section>
      )}
      {view === "pricing" && (savedQuote?.history || []).length > 0 && (
        <section className="panel">
          <h2 className="h2">Past quotes</h2>
          <ul className="paylist">
            {savedQuote.history.map((h, i) => (
              <li key={h.sent_at || i} className="payrow">
                <span style={{ flex: "1 1 260px", fontSize: 15 }}>
                  <strong>{money(h.sent_total)}</strong> · sent {fmtDate(h.sent_at, "en")}
                  {h.accepted_at ? ` · accepted by ${h.accepted_name} on ${fmtDate(h.accepted_at, "en")} · ${h.accepted_choice === "two" ? "2 installments" : "paid in full"}` : " · not accepted"}
                </span>
                {h.sent_agreement && <a href={`${base}/agreement?past=${i}`} target="_blank" rel="noopener noreferrer" className="small-btn" style={{ textDecoration: "none" }}>Agreement</a>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {view === "payments" && (
        <section className="panel panel--blue" id="payments">
          <p style={{ margin: "0 0 12px", fontSize: 15 }}>The artist sees these under &ldquo;Your payments&rdquo;. Tick the box when a payment comes in. Still to pay: <strong>{money(owed)}</strong></p>
          <ul className="paylist">
            {payments.map((p) => {
              const isPaid = p.status === "paid";
              return (
                <li key={p.id} className={isPaid ? "payrow payrow--paid" : "payrow"}>
                  <span className={isPaid ? "paytag paytag--paid" : "paytag"}>{isPaid ? "✓ Paid" : "Not paid"}</span>
                  <span style={{ flex: "1 1 220px", minWidth: 0 }}>
                    <strong>{money(p.amount)}</strong> · {p.description}
                    <span className="muted" style={{ display: "block", fontSize: 13 }}>{p.due_on ? `Due ${p.due_on}` : "No due date"}{isPaid && p.paid_on ? ` · paid on ${p.paid_on}` : ""}</span>
                  </span>
                  {isPaid ? (
                    <>
                      <form action={setPaymentDate} className="inline" style={{ gap: 8 }}>
                        {hidden}
                        <input type="hidden" name="id" value={p.id} />
                        <label className="paydate">Paid on
                          <input name="paid_on" type="date" className="input" defaultValue={p.paid_on || todayIso} max={todayIso} required />
                        </label>
                        <PendingSubmit className="small-btn" pendingText="Saving…">Save date</PendingSubmit>
                      </form>
                      <form action={togglePayment}>
                        {hidden}
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="paid" value="false" />
                        <PendingSubmit className="small-btn" pendingText="Saving…">Undo: not paid</PendingSubmit>
                      </form>
                    </>
                  ) : (
                    <form action={togglePayment} className="inline" style={{ gap: 8 }}>
                      {hidden}
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="paid" value="true" />
                      <label className="paydate">Paid on
                        <input name="paid_on" type="date" className="input" defaultValue={todayIso} max={todayIso} required />
                      </label>
                      <PendingSubmit className="btn btn--dark btn--sm" pendingText="Saving…">Mark as paid</PendingSubmit>
                    </form>
                  )}
                  <Del artistId={artist.id} table="payments" id={p.id} />
                </li>
              );
            })}
          </ul>
          {!payments.length && <p style={{ margin: "0 0 16px", fontSize: 15 }}>No payments yet.</p>}
          {!artist.user_id && artist.email && savedQuote?.accepted_at && unpaid > 0 && (
            <p style={{ margin: "0 0 16px", fontSize: 14 }}>When you mark a payment as paid, {artist.name} automatically gets the email invitation to their dashboard.</p>
          )}
          <form action={addPayment} className="inline">
            {hidden}
            <input name="description" className="input" placeholder="What it's for (e.g. Launchpad · 1st half)" aria-label="Description" required style={{ flex: "2 1 220px" }} />
            <input name="amount" className="input" inputMode="decimal" placeholder="Amount ($)" aria-label="Amount" required style={{ flex: "1 1 110px" }} />
            <input name="due_on" type="date" className="input" aria-label="Due date" style={{ flex: "1 1 150px" }} />
            <button type="submit" className="small-btn small-btn--dark">Add</button>
          </form>
        </section>
      )}

      {view === "songs" && (
        <section className="panel panel--yellow" id="songs">
          <p style={{ margin: "0 0 12px", fontSize: 15 }}>These show on the artist&apos;s profile. The single from their questionnaire is added automatically.</p>

          {sp?.imported !== undefined && (
            <div className="alert alert--ok" role="status">Found {sp.found} songs on {sp.from === "spotify" ? "Spotify" : "Apple Music"} · {sp.imported} new added.</div>
          )}
          {sp?.import_error && <div className="alert" role="alert">Couldn&apos;t get the songs from {sp.import_error === "spotify" ? "Spotify" : "Apple Music"}. Try again in a moment.{sp.detail && <span className="muted" style={{ display: "block", fontSize: 13, marginTop: 4 }}>Detail: {String(sp.detail)}</span>}</div>}
          <p style={{ margin: "0 0 10px", fontSize: 14 }}>
            The artist listens on: <strong>{artist.listen_platform === "apple" ? "Apple Music" : "Spotify"}</strong> (they choose it in their dashboard).
          </p>
          <div className="importgrid">
            {sources.map((src) => (
              <div key={src.key} className="importbox">
                <strong>Bring songs from {src.label}</strong>
                {!src.on ? (
                  <p style={{ margin: 0, fontSize: 14 }}>Not connected yet. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Vercel (see setup notes).</p>
                ) : (
                  <>
                    {src.id && !src.search && (
                      <form action={src.action} className="inline">
                        {hidden}
                        <input type="hidden" name={src.idField} value={src.id} />
                        <button type="submit" className="small-btn small-btn--dark">Bring songs</button>
                        <span className="muted" style={{ fontSize: 13 }}>
                          <a href={src.link(src.id)} target="_blank" rel="noopener noreferrer">linked artist</a>
                          {" · "}<a href={open("songs", `&${src.searchParam}=${encodeURIComponent(artist.name)}`)}>wrong one? search</a>
                        </span>
                      </form>
                    )}
                    {(!src.id || src.search) && (
                      <form method="get" action={base} className="inline">
                        <input type="hidden" name="view" value="songs" />
                        <input name={src.searchParam} className="input" defaultValue={src.search || artist.name} aria-label={`Artist name on ${src.label}`} />
                        <button type="submit" className="small-btn">Search</button>
                      </form>
                    )}
                    {src.results && (src.results.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 14 }}>No artists found with that name. Try another spelling.</p>
                    ) : (
                      <ul className="checks">
                        {src.results.map((r) => (
                          <li key={r.id} style={{ alignItems: "center" }}>
                            <span style={{ flexGrow: 1, fontSize: 14 }}><strong>{r.name}</strong>{r.genre && <span className="muted"> · {r.genre}</span>} · <a href={r.link} target="_blank" rel="noopener noreferrer">check</a></span>
                            <form action={src.action}>
                              {hidden}
                              <input type="hidden" name={src.idField} value={r.id} />
                              <button type="submit" className="small-btn small-btn--dark">This is them</button>
                            </form>
                          </li>
                        ))}
                      </ul>
                    ))}
                  </>
                )}
              </div>
            ))}
          </div>
          <ul className="checks" style={{ margin: "0 0 16px" }}>
            {songs.map((s) => (
              <li key={s.id} style={{ alignItems: "center" }}>
                {s.artwork_url && <img src={s.artwork_url} alt="" width={36} height={36} style={{ borderRadius: 6, border: "1.5px solid #1E1B2E" }} />}
                <span style={{ flexGrow: 1 }}><strong>{s.title}</strong>{s.release_date && <> · {fmtDate(s.release_date, "en")}</>}{s.spotify_url && <> · <a href={s.spotify_url} target="_blank" rel="noopener noreferrer">Spotify</a></>}{s.link && <> · <a href={s.link} target="_blank" rel="noopener noreferrer">{s.link.includes("music.apple.com") ? "Apple Music" : "link"}</a></>}</span>
                <form action={toggleProjectSong}>
                  {hidden}
                  <input type="hidden" name="song_id" value={s.id} />
                  <input type="hidden" name="on" value={String(!s.is_project)} />
                  <button type="submit" className={s.is_project ? "small-btn small-btn--dark" : "small-btn"} title="Agency projects get their own steps and show in the artist's song menu">
                    {s.is_project ? "★ Agency project" : "Make agency project"}
                  </button>
                </form>
                <Del artistId={artist.id} table="songs" id={s.id} />
              </li>
            ))}
          </ul>
          <form action={addSong} className="inline">
            {hidden}
            <input name="title" className="input" placeholder="Song title" aria-label="Song title" required />
            <input name="release_date" type="date" className="input" aria-label="Release date" style={{ flex: "0 1 180px" }} />
            <input name="link" className="input" placeholder="Spotify / YouTube link (optional)" aria-label="Link" />
            <button type="submit" className="small-btn small-btn--dark">Add</button>
          </form>
        </section>
      )}

      {view === "timeline" && (
        <section className="panel panel--blue" id="timeline">
          <ul className="checks" style={{ margin: "0 0 16px" }}>
            {milestones.map((m) => (
              <li key={m.id} style={{ alignItems: "center" }}>
                <form action={toggleMilestone}>
                  {hidden}
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="done" value={String(!m.done)} />
                  <button type="submit" className="box" aria-label={m.done ? "Mark pending" : "Mark done"} style={{ cursor: "pointer", borderRadius: 999, background: m.done ? "#1E1B2E" : "#fff" }} />
                </form>
                <span style={{ flexGrow: 1 }}><strong>{fmtDate(m.happens_on, "en")}</strong> · {m.body}</span>
                <Del artistId={artist.id} table="milestones" id={m.id} />
              </li>
            ))}
          </ul>
          {!milestones.length && <p style={{ margin: "0 0 16px", fontSize: 15 }}>No dates yet.</p>}
          <form action={addMilestone} className="inline">
            {hidden}
            <input name="happens_on" type="date" className="input" aria-label="Date" required style={{ flex: "0 1 180px" }} />
            <input name="body" className="input" placeholder="Milestone…" aria-label="Milestone" required />
            <button type="submit" className="small-btn small-btn--dark">Add</button>
          </form>
        </section>
      )}

      {view === "notes" && (
        <section className="panel" id="notes">
          <form action={addNote} className="stack" style={{ gap: 10, marginBottom: 20 }}>
            {hidden}
            <textarea name="body" className="input" placeholder="Write a note the artist will see…" aria-label="Note" required />
            <button type="submit" className="small-btn small-btn--dark" style={{ alignSelf: "flex-start" }}>Post note</button>
          </form>
          <div className="stack" style={{ gap: 12 }}>
            {notes.map((n) => (
              <div key={n.id} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <div className="anote" style={{ flexGrow: 1 }}><div className="muted" style={{ fontSize: 13 }}>{fmtDate(n.created_at, "en")}</div>{n.body}</div>
                <Del artistId={artist.id} table="notes" id={n.id} />
              </div>
            ))}
          </div>
        </section>
      )}

      {view === "details" && (
        <section className="panel panel--lilac" id="details">
          <form action={updateArtist} className="stack" style={{ gap: 16 }}>
            {hidden}
            <div className="fgrid">
              <div className="field"><label htmlFor="ar-name">Artist name</label><input id="ar-name" name="name" className="input" defaultValue={artist.name} required /></div>
              <div className="field"><label htmlFor="ar-email">Email <span className="muted" style={{ fontWeight: 400 }}>(needed for the invitation)</span></label><input id="ar-email" name="email" type="email" className="input" defaultValue={artist.email || ""} /></div>
              <div className="field">
                <label htmlFor="ar-lang">Language</label>
                <select id="ar-lang" name="lang" className="input" defaultValue={artist.lang}><option value="es">Spanish</option><option value="en">English</option></select>
              </div>
              <div className="field"><label htmlFor="ar-single">Single</label><input id="ar-single" name="single_title" className="input" defaultValue={artist.single_title || ""} /></div>
              <div className="field"><label htmlFor="ar-date">Release date</label><input id="ar-date" name="release_date" type="date" className="input" defaultValue={artist.release_date || ""} /></div>
              <div className="field"><label htmlFor="ar-closed">Package close date</label><input id="ar-closed" name="closed_at" type="date" className="input" defaultValue={artist.closed_at || ""} /></div>
            </div>
            <div className="field">
              <fieldset>
                <legend>Packages purchased</legend>
                <div className="opts">
                  {PACKAGE_OPTIONS.map((p) => (
                    <label key={p} className="opt"><input type="checkbox" name="packages" value={p} defaultChecked={(artist.packages || []).includes(p)} /> {p}</label>
                  ))}
                </div>
              </fieldset>
            </div>
            <div className="field">
              <fieldset>
                <legend>Monthly membership</legend>
                <label className="opt"><input type="checkbox" name="monthly_member" defaultChecked={!!artist.monthly_member} /> Pays a monthly membership: unlocks the release calendar, the content calendar and "Your brand"</label>
              </fieldset>
            </div>
            <button type="submit" className="btn btn--dark btn--sm" style={{ alignSelf: "flex-start" }}>Save details</button>
          </form>
          {artist.email ? (
            <form action={resendInvite} style={{ marginTop: 16 }}>
              {hidden}
              <PendingSubmit className="small-btn">{artist.user_id ? "Resend invitation" : "Send invitation"}</PendingSubmit>
            </form>
          ) : (
            <p className="muted" style={{ margin: "16px 0 0", fontSize: 14 }}>Add the artist&apos;s email above and save to be able to send them an invitation.</p>
          )}
        </section>
      )}

      {view && <a href={base} className="small-btn" style={{ alignSelf: "flex-start", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>← Back to all boxes</a>}
    </AdminShell>
  );
}
