"use server";

// Saving the "Road to release day". The admin edits any artist's; the artist edits their own.
// Only real changes are stored (road_items), so milestones nobody touched keep following the release date.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getViewer, supabaseAdmin } from "../lib/supabase";
import { ROADMAP, addDays } from "../lib/roadmap";

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
const clean = (v, max) => String(v || "").trim().slice(0, max);

async function roadViewer(formData) {
  const { user, profile } = await getViewer();
  if (!user) redirect("/login");
  const isAdmin = profile?.role === "admin";
  const artistId = isAdmin ? String(formData.get("artist_id") || "") : profile?.artist_id;
  if (!artistId) redirect("/login");
  const db = supabaseAdmin();
  let songId = String(formData.get("song_id") || "") || null;
  if (songId) {
    const { data } = await db.from("songs").select("id").eq("id", songId).eq("artist_id", artistId).maybeSingle();
    if (!data) redirect(isAdmin ? `/admin/artists/${artistId}` : "/dashboard");
  }
  // Only go back to the admin artist page or the dashboard (with its song).
  const wanted = String(formData.get("back") || "");
  const fallback = isAdmin ? `/admin/artists/${artistId}?view=road` : "/dashboard";
  const ok = isAdmin
    ? wanted.startsWith(`/admin/artists/${artistId}?`) || wanted.startsWith(`/dashboard?artist=${artistId}`)
    : wanted === "/dashboard" || wanted.startsWith("/dashboard?");
  const back = ok ? wanted : fallback;
  return { isAdmin, artistId, songId, db, back };
}

const scoped = (q, artistId, songId) => {
  const r = q.eq("artist_id", artistId);
  return songId ? r.eq("song_id", songId) : r.is("song_id", null);
};

function done(back, isAdmin) {
  revalidatePath("/dashboard");
  revalidatePath("/admin/artists/[id]", "page");
  const sep = back.includes("?") ? "&" : "?";
  redirect(isAdmin && back.startsWith("/admin") ? `${back}${sep}ok=road_saved` : `${back}${sep}road=1`);
}

export async function saveRoadmap(formData) {
  const { isAdmin, artistId, songId, db, back } = await roadViewer(formData);
  const by = isAdmin ? "agency" : "artist";

  // The release date lives on the song (or on the artist when there is no agency song).
  const oldRelease = isDate(formData.get("old_release")) ? formData.get("old_release") : null;
  const release = isDate(formData.get("release_date")) ? formData.get("release_date") : null;
  if (release !== oldRelease) {
    if (songId) await db.from("songs").update({ release_date: release }).eq("id", songId).eq("artist_id", artistId);
    else await db.from("artists").update({ release_date: release }).eq("id", artistId);
  }

  const { data: existing } = await scoped(db.from("road_items").select("*"), artistId, songId);
  const prev = existing || [];
  const same = (a, b) => a && ["base_key", "happens_on", "title", "tip", "done", "hidden"].every((k) => (a[k] ?? null) === (b[k] ?? null));
  const out = [];

  const n = Math.min(Number(formData.get("n")) || 0, 100);
  for (let i = 0; i < n; i++) {
    const key = String(formData.get(`key_${i}`) || "");
    const date = isDate(formData.get(`date_${i}`)) ? formData.get(`date_${i}`) : null;
    const title = clean(formData.get(`title_${i}`), 160);
    const tip = clean(formData.get(`tip_${i}`), 300);
    const doneVal = formData.get(`done_${i}`);
    const removed = formData.get(`remove_${i}`) === "on";

    if (key.startsWith("custom:")) {
      if (removed || !date || !title) continue;
      const old = prev.find((p) => p.id === key.slice(7));
      out.push({ old, row: { base_key: null, happens_on: date, title, tip: tip || null, done: doneVal === "yes", hidden: false } });
      continue;
    }
    const m = ROADMAP.find((x) => x.key === key && !x.release);
    if (!m) continue;
    // Unchanged fields are left empty so they keep following the defaults.
    const followsRelease = !date || (release && date === addDays(release, m.days)) || (oldRelease && date === addDays(oldRelease, m.days));
    const row = {
      base_key: m.key,
      happens_on: followsRelease ? null : date,
      title: !title || title === m.en || title === m.es ? null : title,
      tip: tip === m.tip.en || tip === m.tip.es ? null : tip,
      done: doneVal === "yes" ? true : doneVal === "no" ? false : null,
      hidden: removed,
    };
    if (!row.happens_on && !row.title && row.tip === null && row.done === null && !row.hidden) continue;
    out.push({ old: prev.find((p) => p.base_key === m.key), row });
  }

  // A new milestone.
  const newDate = isDate(formData.get("new_date")) ? formData.get("new_date") : null;
  const newTitle = clean(formData.get("new_title"), 160);
  if (newDate && newTitle) {
    out.push({ old: null, row: { base_key: null, happens_on: newDate, title: newTitle, tip: clean(formData.get("new_tip"), 300) || null, done: false, hidden: false } });
  }

  // Replace the song's edits. Rows nobody changed keep who last edited them.
  await scoped(db.from("road_items").delete(), artistId, songId);
  if (out.length) {
    await db.from("road_items").insert(out.map(({ old, row }) => ({
      ...row,
      artist_id: artistId,
      song_id: songId,
      updated_by: same(old, row) ? old.updated_by : by,
      updated_at: same(old, row) ? old.updated_at : new Date().toISOString(),
    })));
  }
  done(back, isAdmin);
}

// Back to the suggested dates: removes every change for this song.
export async function resetRoadmap(formData) {
  const { isAdmin, artistId, songId, db, back } = await roadViewer(formData);
  await scoped(db.from("road_items").delete(), artistId, songId);
  done(back, isAdmin);
}
