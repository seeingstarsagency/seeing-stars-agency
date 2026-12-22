"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getViewer, supabaseAdmin } from "../../lib/supabase";
import { PACKAGE_OPTIONS } from "../../lib/steps";
import { ensureSteps, makeProjectSong } from "../../lib/steps-db";
import { SITE_URL, spotifyConfigured } from "../../lib/env";
import { SECTIONS, readAnswers, cleanUrl } from "../../lib/questions";
import { applyIntake } from "../../lib/intake";
import { appleArtistSongs } from "../../lib/apple-music";
import { spotifyArtistSongs } from "../../lib/spotify";
import { randomBytes } from "node:crypto";
import { normalizeQuote, startingQuote } from "../../lib/pricing";
import { quoteSnapshot, quoteEmail, QUOTE_DAYS } from "../../lib/quote-send";
import { sendEmail } from "../../lib/mail";
import { ADMIN_EMAIL } from "../../lib/env";

async function requireAdmin() {
  const v = await getViewer();
  if (v.profile?.role !== "admin") redirect("/login");
  return v.supabase;
}

const str = (fd, k, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);
const siteUrl = SITE_URL;
const today = () => new Date().toISOString().slice(0, 10);

// name and packages fill in the "for {name}" and "{package}" parts of the invitation email template.
async function invite(email, lang, name, packages) {
  const admin = supabaseAdmin();
  const pkg = (packages || []).join(" + ");
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${siteUrl()}/auth/confirm?next=/account/set-password`,
    data: { lang, ...(name ? { artist_name: name } : {}), ...(pkg ? { package: pkg } : {}) },
  });
  if (error) return { error: error.message };
  return { userId: data.user.id };
}

// Create an artist (from a questionnaire or by hand), their checklist, and invite them.
export async function createArtist(formData) {
  const supabase = await requireAdmin();
  const admin = supabaseAdmin();
  const submissionId = str(formData, "submission_id", 60) || null;
  const email = str(formData, "email").toLowerCase();
  const name = str(formData, "name");
  // Email is optional: it can be added later from "Artist details" (needed only for the invitation).
  if (!name) redirect(`${submissionId ? `/admin/submissions/${submissionId}` : "/admin/artists/new"}?error=missing`);

  let answers = {};
  if (submissionId) {
    const { data } = await supabase.from("intake_submissions").select("answers").eq("id", submissionId).maybeSingle();
    answers = data?.answers || {};
  }

  const packages = formData.getAll("packages").map(String).filter((p) => PACKAGE_OPTIONS.includes(p));
  const lang = formData.get("lang") === "es" ? "es" : "en";
  const { data: artist, error } = await supabase
    .from("artists")
    .insert({
      name,
      email: email || null,
      lang,
      packages,
      legal_name: str(formData, "legal_name") || answers.legal_name || null,
      single_title: str(formData, "single_title") || null,
      release_date: str(formData, "release_date", 10) || null,
      intake_id: submissionId,
    })
    .select("id")
    .single();
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  await ensureSteps(supabase, artist.id, null);
  const single = str(formData, "single_title");
  if (single) await makeProjectSong(supabase, artist.id, single, str(formData, "release_date", 10) || null);
  if (submissionId) {
    await supabase.from("intake_submissions").update({ status: "converted", artist_id: artist.id }).eq("id", submissionId);
  }

  const sendInvite = formData.get("send_invite") === "on" && Boolean(email);
  let note = "created";
  if (sendInvite) {
    const res = await invite(email, lang, name, packages);
    if (res.userId) {
      await admin.from("profiles").upsert({ id: res.userId, role: "artist", artist_id: artist.id });
      await admin.from("artists").update({ user_id: res.userId }).eq("id", artist.id);
      note = "invited";
    } else {
      note = "invite_failed";
    }
  }
  revalidatePath("/admin");
  redirect(`/admin/artists/${artist.id}?ok=${note}`);
}

export async function resendInvite(formData) {
  await requireAdmin();
  const admin = supabaseAdmin();
  const id = str(formData, "artist_id", 60);
  const { data: artist } = await admin.from("artists").select("id, email, lang, name, packages").eq("id", id).single();
  if (!artist?.email) redirect(`/admin/artists/${id}?view=details&ok=no_email`);
  const res = await invite(artist.email, artist.lang, artist.name, artist.packages);
  if (res.userId) {
    await admin.from("profiles").upsert({ id: res.userId, role: "artist", artist_id: artist.id });
    await admin.from("artists").update({ user_id: res.userId }).eq("id", artist.id);
  }
  redirect(`/admin/artists/${id}?view=details&ok=${res.userId ? "invited" : "invite_failed"}`);
}

export async function updateArtist(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  await supabase
    .from("artists")
    .update({
      name: str(formData, "name"),
      email: str(formData, "email").toLowerCase() || null,
      lang: formData.get("lang") === "es" ? "es" : "en",
      packages: formData.getAll("packages").map(String).filter((p) => PACKAGE_OPTIONS.includes(p)),
      monthly_member: formData.get("monthly_member") === "on",
      single_title: str(formData, "single_title") || null,
      release_date: str(formData, "release_date", 10) || null,
      closed_at: str(formData, "closed_at", 10) || null,
    })
    .eq("id", id);
  revalidatePath(`/admin/artists/${id}`);
  redirect(`/admin/artists/${id}?view=details&ok=saved`);
}

export async function updateSteps(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const song = str(formData, "song", 60);
  const { data: current } = await supabase.from("artist_steps").select("id, status, done_on").eq("artist_id", id);
  const byId = Object.fromEntries((current || []).map((r) => [r.id, r]));
  const allowed = ["had", "done", "in_progress", "pending"];
  for (const [name, value] of formData.entries()) {
    if (!name.startsWith("status_")) continue;
    const row = byId[name.slice(7)];
    const status = String(value);
    if (!row || !allowed.includes(status) || row.status === status) continue;
    const done_on = status === "done" ? row.done_on || today() : null;
    await supabase.from("artist_steps").update({ status, done_on, updated_at: new Date().toISOString() }).eq("id", row.id).eq("artist_id", id);
  }
  revalidatePath(`/admin/artists/${id}`);
  revalidatePath("/dashboard/astro");
  if (str(formData, "back", 20) === "astro") redirect(`/admin/artists/${id}/astro?ok=saved#brand`);
  const pkg = str(formData, "pkg", 20);
  redirect(`/admin/artists/${id}?view=steps&ok=saved${pkg ? `&pkg=${encodeURIComponent(pkg)}` : ""}${song ? `&song=${song}` : ""}`);
}

// Turn a song into an agency project (it gets its own step list) or back.
export async function toggleProjectSong(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const songId = str(formData, "song_id", 60);
  const on = formData.get("on") === "true";
  await supabase.from("songs").update({ is_project: on }).eq("id", songId).eq("artist_id", id);
  if (on) await ensureSteps(supabase, id, songId);
  revalidatePath(`/admin/artists/${id}`);
  revalidatePath("/dashboard");
  redirect(`/admin/artists/${id}?view=songs${on ? `&song=${songId}` : ""}`);
}

// Add a song to work on from the Steps box (often unreleased): it becomes an agency project with its own steps.
export async function addProjectSong(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const date = str(formData, "release_date", 10);
  const songId = await makeProjectSong(supabase, id, str(formData, "title", 200), /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null);
  revalidatePath(`/admin/artists/${id}`);
  revalidatePath("/dashboard");
  const pkg = str(formData, "pkg", 20);
  redirect(`/admin/artists/${id}?view=steps${pkg ? `&pkg=${encodeURIComponent(pkg)}` : ""}${songId ? `&song=${songId}&ok=song_added` : ""}`);
}

// Fix a song's title or release date (from the Steps box).
export async function updateSong(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const songId = str(formData, "song_id", 60);
  const title = str(formData, "title", 200);
  const date = str(formData, "release_date", 10);
  if (title) {
    await supabase.from("songs").update({ title, release_date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null }).eq("id", songId).eq("artist_id", id);
  }
  revalidatePath(`/admin/artists/${id}`);
  revalidatePath("/dashboard");
  const pkg = str(formData, "pkg", 20);
  redirect(`/admin/artists/${id}?view=steps${pkg ? `&pkg=${encodeURIComponent(pkg)}` : ""}&song=${songId}&ok=saved`);
}

export async function addNextStep(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const body = str(formData, "body", 500);
  if (body) await supabase.from("next_steps").insert({ artist_id: id, owner: formData.get("owner") === "artist" ? "artist" : "agency", body });
  redirect(`/admin/artists/${id}?view=next`);
}

export async function toggleNextStep(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  await supabase.from("next_steps").update({ done: formData.get("done") === "true" }).eq("id", str(formData, "id", 60));
  redirect(`/admin/artists/${id}?view=next`);
}

export async function addNote(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const body = str(formData, "body", 2000);
  if (body) await supabase.from("notes").insert({ artist_id: id, body });
  redirect(`/admin/artists/${id}?view=notes`);
}

export async function addMilestone(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const body = str(formData, "body", 300);
  const date = str(formData, "happens_on", 10);
  if (body && date) await supabase.from("milestones").insert({ artist_id: id, body, happens_on: date });
  redirect(`/admin/artists/${id}?view=timeline`);
}

export async function addSong(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const title = str(formData, "title", 200);
  if (title) {
    await supabase.from("songs").insert({ artist_id: id, title, release_date: str(formData, "release_date", 10) || null, link: cleanUrl(formData.get("link")) || null });
  }
  redirect(`/admin/artists/${id}?view=songs`);
}

export async function toggleMilestone(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  await supabase.from("milestones").update({ done: formData.get("done") === "true" }).eq("id", str(formData, "id", 60));
  redirect(`/admin/artists/${id}?view=timeline`);
}

// ---------- Payments (the artist sees them under "Your payments") ----------
export async function addPayment(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const description = str(formData, "description", 200);
  const amount = Math.round(Number(String(formData.get("amount") || "").replace(/[^0-9.]/g, "")) * 100) / 100;
  const due = str(formData, "due_on", 10);
  if (description && Number.isFinite(amount)) {
    await supabase.from("payments").insert({ artist_id: id, description, amount, due_on: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null });
  }
  redirect(`/admin/artists/${id}?view=payments`);
}

export async function togglePayment(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const paid = formData.get("paid") === "true";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const picked = str(formData, "paid_on", 10);
  const paidOn = /^\d{4}-\d{2}-\d{2}$/.test(picked) ? picked : today;
  await supabase.from("payments").update({ status: paid ? "paid" : "pending", paid_on: paid ? paidOn : null }).eq("id", str(formData, "id", 60)).eq("artist_id", id);
  revalidatePath("/dashboard");
  // An artist who accepted their quote gets the dashboard invitation when their first payment comes in.
  if (paid) {
    const admin = supabaseAdmin();
    const { data: artist } = await admin.from("artists").select("id, email, lang, name, packages, user_id").eq("id", id).maybeSingle();
    if (artist && !artist.user_id && artist.email) {
      const { data: quote } = await admin.from("artist_quotes").select("accepted_at").eq("artist_id", id).maybeSingle();
      if (quote?.accepted_at) {
        const res = await invite(artist.email, artist.lang, artist.name, artist.packages?.length ? artist.packages : ["Launchpad"]);
        if (res.userId) {
          await admin.from("profiles").upsert({ id: res.userId, role: "artist", artist_id: artist.id });
          await admin.from("artists").update({ user_id: res.userId }).eq("id", artist.id);
        }
        redirect(`/admin/artists/${id}?view=payments&ok=${res.userId ? "paid_invited" : "invite_failed"}`);
      }
    }
  }
  redirect(`/admin/artists/${id}?view=payments`);
}

// Change the day a payment came in (it may have been paid before it was marked here).
export async function setPaymentDate(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const date = str(formData, "paid_on", 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    await supabase.from("payments").update({ paid_on: date }).eq("id", str(formData, "id", 60)).eq("artist_id", id).eq("status", "paid");
  }
  revalidatePath("/dashboard");
  redirect(`/admin/artists/${id}?view=payments&ok=saved`);
}

// Delete a row from one of the artist's lists.
export async function deleteItem(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const table = String(formData.get("table"));
  const itemId = str(formData, "id", 60);
  if (!["next_steps", "notes", "milestones", "artist_files", "songs", "payments"].includes(table)) redirect(`/admin/artists/${id}`);
  if (table === "artist_files") {
    const { data } = await supabase.from("artist_files").select("path").eq("id", itemId).maybeSingle();
    if (data?.path) await supabaseAdmin().storage.from("artist-files").remove([data.path]);
  }
  await supabase.from(table).delete().eq("id", itemId).eq("artist_id", id);
  revalidatePath("/dashboard");
  const back = str(formData, "back", 40);
  if (table === "songs" && back.startsWith("steps:")) redirect(`/admin/artists/${id}?view=steps&pkg=${encodeURIComponent(back.slice(6))}&ok=song_deleted`);
  const VIEW = { next_steps: "next", notes: "notes", milestones: "timeline", artist_files: "files", songs: "songs", payments: "payments" };
  redirect(`/admin/artists/${id}?view=${VIEW[table]}`);
}

// Files go straight from the browser to storage (no size limit from the website server).
export async function getUploadTicket(artistId, fileName) {
  await requireAdmin();
  const safe = String(fileName).replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "file";
  const path = `${artistId}/${Date.now()}-${safe}`;
  const { data, error } = await supabaseAdmin().storage.from("artist-files").createSignedUploadUrl(path);
  if (error) return { error: error.message };
  return { path, token: data.token };
}

export async function registerFile(artistId, name, path) {
  await requireAdmin();
  if (!String(path).startsWith(`${artistId}/`)) return { error: "bad path" };
  const { error } = await supabaseAdmin().from("artist_files").insert({ artist_id: artistId, name: String(name).slice(0, 200), path });
  revalidatePath(`/admin/artists/${artistId}`);
  return error ? { error: error.message } : { ok: true };
}

export async function archiveSubmission(formData) {
  const supabase = await requireAdmin();
  await supabase.from("intake_submissions").update({ status: "archived" }).eq("id", str(formData, "id", 60));
  redirect("/admin/requests");
}

// The admin types in (or corrects) an artist's Launchpad questionnaire, e.g. from a paper copy.
export async function saveIntakeForArtist(formData) {
  await requireAdmin();
  const artistId = str(formData, "artist_id", 60);
  const answers = readAnswers(formData, SECTIONS);
  const res = await applyIntake(supabaseAdmin(), artistId, answers);
  if (res.error) redirect(`/admin/artists/${artistId}/intake?error=${encodeURIComponent(res.error)}`);
  revalidatePath(`/admin/artists/${artistId}`);
  redirect(`/admin/artists/${artistId}/questionnaire?ok=intake`);
}

// Add imported songs without duplicates: a song already on the list (same title)
// just gets the missing details (other platform's link, artwork, date).
async function mergeSongs(supabase, artistId, songs) {
  const { data: existing } = await supabase.from("songs").select("*").eq("artist_id", artistId);
  const byTitle = new Map((existing || []).map((s) => [s.title.trim().toLowerCase(), s]));
  let added = 0;
  for (const s of songs) {
    const prev = byTitle.get(s.title.trim().toLowerCase());
    if (prev) {
      const patch = {};
      for (const k of ["link", "spotify_url", "artwork_url", "release_date"]) if (s[k] && !prev[k]) patch[k] = s[k];
      if (!prev.source_id) patch.source_id = s.source_id;
      if (Object.keys(patch).length) await supabase.from("songs").update(patch).eq("id", prev.id);
      continue;
    }
    const { error } = await supabase.from("songs").insert({ artist_id: artistId, ...s });
    if (error) console.error("song insert failed", error.message);
    if (!error) {
      added++;
      byTitle.set(s.title.trim().toLowerCase(), s);
    }
  }
  return added;
}

// Bring the artist's released songs from Apple Music's public catalog.
export async function importAppleSongs(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const appleId = str(formData, "apple_artist_id", 20).replace(/\D/g, "");
  if (!appleId) redirect(`/admin/artists/${id}?view=songs&import_error=apple`);
  let songs;
  try {
    songs = await appleArtistSongs(appleId);
  } catch (e) {
    redirect(`/admin/artists/${id}?view=songs&import_error=apple&detail=${encodeURIComponent(String(e?.message || e).slice(0, 160))}`);
  }
  await supabase.from("artists").update({ apple_artist_id: appleId }).eq("id", id);
  const added = await mergeSongs(supabase, id, songs);
  revalidatePath(`/admin/artists/${id}`);
  revalidatePath("/dashboard");
  redirect(`/admin/artists/${id}?view=songs&imported=${added}&found=${songs.length}&from=apple`);
}

// Same, from Spotify (needs the Spotify app keys in Vercel).
export async function importSpotifySongs(formData) {
  const supabase = await requireAdmin();
  const id = str(formData, "artist_id", 60);
  const spId = str(formData, "spotify_artist_id", 40).replace(/[^A-Za-z0-9]/g, "");
  if (!spId || !spotifyConfigured()) redirect(`/admin/artists/${id}?view=songs&import_error=spotify`);
  let songs;
  try {
    songs = await spotifyArtistSongs(spId);
  } catch (e) {
    redirect(`/admin/artists/${id}?view=songs&import_error=spotify&detail=${encodeURIComponent(String(e?.message || e).slice(0, 160))}`);
  }
  await supabase.from("artists").update({ spotify_artist_id: spId }).eq("id", id);
  const added = await mergeSongs(supabase, id, songs);
  revalidatePath(`/admin/artists/${id}`);
  revalidatePath("/dashboard");
  redirect(`/admin/artists/${id}?view=songs&imported=${added}&found=${songs.length}&from=spotify`);
}

// ---------- New requests ("Find your package") ----------
// Spam: removed for good.
export async function deleteSubmission(formData) {
  const supabase = await requireAdmin();
  await supabase.from("intake_submissions").delete().eq("id", str(formData, "id", 60));
  revalidatePath("/admin");
  revalidatePath("/admin/requests");
  redirect("/admin/requests?ok=deleted");
}

// Already working with us: leaves the "new" list but stays on record (and can be undone).
export async function markSubmissionWithUs(formData) {
  const supabase = await requireAdmin();
  const undo = formData.get("undo") === "1";
  await supabase.from("intake_submissions").update({ status: undo ? "new" : "converted" }).eq("id", str(formData, "id", 60));
  revalidatePath("/admin");
  revalidatePath("/admin/requests");
  redirect(`/admin/requests?ok=${undo ? "restored" : "checked"}`);
}

// Help inbox: mark an artist's open messages as solved.
export async function setHelpStatus(formData) {
  const supabase = await requireAdmin();
  const artistId = str(formData, "artist_id", 60);
  await supabase.from("help_messages").update({ status: "resolved" }).eq("artist_id", artistId).eq("sender", "artist").eq("status", "open");
  revalidatePath("/admin");
  redirect(`/admin/help#t-${artistId}`);
}

// Help inbox: answer an artist inside the website. Their open messages count as answered.
export async function replyHelp(formData) {
  const supabase = await requireAdmin();
  const artistId = str(formData, "artist_id", 60);
  const body = String(formData.get("body") || "").trim().slice(0, 4000);
  if (body) {
    await supabaseAdmin().from("help_messages").insert({ artist_id: artistId, sender: "agency", body, status: "resolved", seen_by_artist: false });
    await supabase.from("help_messages").update({ status: "resolved" }).eq("artist_id", artistId).eq("sender", "artist").eq("status", "open");
  }
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  redirect(`/admin/help?ok=sent#t-${artistId}`);
}

// Launchpad price calculator: one saved quote per artist (admin only).
export async function saveQuote(artistId, data, total) {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  const amount = Math.round(Number(total) * 100) / 100;
  if (!Number.isFinite(amount) || !data || typeof data !== "object") return { error: "Invalid quote" };
  const { error } = await supabase
    .from("artist_quotes")
    .upsert({ artist_id: id, data, total: amount, updated_at: new Date().toISOString() });
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: error.message } : { ok: true };
}

// Turn the quote into payments the artist sees: one, or two halves.
export async function quoteToPayments(artistId, total, halves, lang = "en") {
  const supabase = await requireAdmin();
  const id = String(artistId).slice(0, 60);
  const amount = Math.round(Number(total) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Invalid amount" };
  // 50% to start the work; 50% once the final report (release passport) is delivered, so no due date yet.
  const es = lang === "es";
  const first = Math.round((amount / 2) * 100) / 100;
  const start = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const rows = halves
    ? [
        { artist_id: id, description: es ? "Launchpad · 50% para comenzar" : "Launchpad · 50% to get started", amount: first, due_on: start },
        { artist_id: id, description: es ? "Launchpad · 50% al entregar el informe final" : "Launchpad · 50% on delivery of the final report", amount: Math.round((amount - first) * 100) / 100 },
      ]
    : [{ artist_id: id, description: "Launchpad", amount, due_on: start }];
  const { error } = await supabase.from("payments").insert(rows);
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: error.message } : { ok: true };
}

// Send the saved quote to the artist: a branded email with the Service Agreement attached
// and a private link (no login) where they accept it. Sending again replaces the old link.
// test: send it only to this address (or the agency inbox), with a preview link (nothing is saved, the artist gets nothing).
export async function sendQuote(artistId, test = false, testTo = "") {
  await requireAdmin();
  const admin = supabaseAdmin();
  const id = String(artistId).slice(0, 60);
  const { data: artist } = await admin.from("artists").select("id, name, email, lang").eq("id", id).maybeSingle();
  if (!artist) return { error: "Artist not found." };
  if (!artist.email && !test) return { error: "Add the artist's email in Artist details first." };
  const { data: row } = await admin.from("artist_quotes").select("data, accepted_at, agreement_path").eq("artist_id", id).maybeSingle();
  if (!row) return { error: "Save the quote first." };
  if (row.accepted_at && !test) return { error: "This quote was already accepted." };

  const lang = artist.lang === "es" ? "es" : "en";
  // This artist's own agreement if there is one; otherwise the general one from Settings.
  const own = row.agreement_path || "";
  let agreementPath = own;
  if (!agreementPath) {
    const { data: setting } = await admin.from("agency_settings").select("value").eq("key", `agreement_${lang}`).maybeSingle();
    if (!setting?.value) return { error: `Upload ${artist.name}'s Service Agreement below, or the general one (${lang === "es" ? "Spanish" : "English"}) in Settings, first.` };
    agreementPath = setting.value;
  }
  const file = await admin.storage.from("artist-files").download(agreementPath);
  if (file.error) return { error: own ? "Could not read this artist's Service Agreement PDF. Upload it again." : "Could not read the Service Agreement PDF. Upload it again in Settings." };
  const pdf = Buffer.from(await file.data.arrayBuffer()).toString("base64");

  const q = normalizeQuote(row.data, startingQuote([], []));
  const snap = quoteSnapshot(q, lang);
  if (test) {
    const mail = quoteEmail({ snap, artistName: artist.name, link: `${siteUrl()}/quote/test-${id}` });
    const to = String(testTo || "").trim().slice(0, 200) || ADMIN_EMAIL();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { error: "That email address doesn't look right." };
    const res = await sendEmail({
      to,
      ...mail,
      subject: `[TEST] ${mail.subject}`,
      attachments: [{ filename: agreementFilename(lang, own ? artist.name : ""), content: pdf }],
    });
    return res.error ? { error: res.error } : { ok: true, test: true, to };
  }

  const token = randomBytes(24).toString("base64url");
  const link = `${siteUrl()}/quote/${token}`;
  const mail = quoteEmail({ snap, artistName: artist.name, link });
  const res = await sendEmail({
    to: artist.email,
    bcc: ADMIN_EMAIL(),
    replyTo: ADMIN_EMAIL(),
    ...mail,
    attachments: [{ filename: agreementFilename(lang, own ? artist.name : ""), content: pdf }],
  });
  if (res.error) return { error: res.error };

  const now = new Date();
  const { error } = await admin
    .from("artist_quotes")
    .update({
      token,
      sent_at: now.toISOString(),
      expires_at: new Date(now.getTime() + QUOTE_DAYS * 864e5).toISOString(),
      sent_lang: lang,
      sent_data: snap,
      sent_total: snap.total,
      sent_agreement: agreementPath,
    })
    .eq("artist_id", id);
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: "The email was sent, but saving the link failed: " + error.message } : { ok: true, sentAt: now.toISOString() };
}

// After a quote was accepted: keep it in the history and start a new one (for a new Launchpad).
// The old payments stay; the new quote starts from the current checklist with the same prices.
export async function startNewQuote(formData) {
  await requireAdmin();
  const admin = supabaseAdmin();
  const id = String(formData.get("artist_id") || "").slice(0, 60);
  const { data: row } = await admin.from("artist_quotes").select("*").eq("artist_id", id).maybeSingle();
  if (!row) redirect(`/admin/artists/${id}?view=pricing`);
  const past = row.sent_at ? {
    sent_at: row.sent_at, sent_lang: row.sent_lang, sent_data: row.sent_data, sent_total: row.sent_total,
    sent_agreement: row.sent_agreement, accepted_at: row.accepted_at, accepted_name: row.accepted_name,
    accepted_choice: row.accepted_choice, archived_at: new Date().toISOString(),
  } : null;

  const [{ data: songs }, { data: rows }] = await Promise.all([
    admin.from("songs").select("id, title, release_date").eq("artist_id", id).eq("is_project", true),
    admin.from("artist_steps").select("song_id, step_key, status").eq("artist_id", id),
  ]);
  const todayIso = today();
  const upcoming = (songs || []).filter((x) => !x.release_date || x.release_date >= todayIso);
  const fresh = startingQuote(upcoming, rows || []);
  const old = row.data || {};
  const data = { ...fresh, prices: { ...fresh.prices, ...(old.prices || {}) }, rules: { ...fresh.rules, ...(old.rules || {}) } };

  const { error } = await admin.from("artist_quotes").update({
    data,
    total: 0,
    updated_at: new Date().toISOString(),
    history: past ? [past, ...(row.history || [])] : row.history || [],
    token: null, sent_at: null, expires_at: null, sent_lang: null, sent_data: null, sent_total: null,
    sent_agreement: null, agreement_path: null, accepted_at: null, accepted_name: null, accepted_choice: null,
  }).eq("artist_id", id);
  revalidatePath(`/admin/artists/${id}`);
  redirect(`/admin/artists/${id}?view=pricing&ok=${error ? "error" : "new_quote"}`);
}

// File name of the attached agreement: the artist's name when it was written for them.
function agreementFilename(lang, artistName) {
  const base = lang === "es" ? "Contrato de Servicio Launchpad" : "Launchpad Service Agreement";
  const who = String(artistName || "").replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 80);
  return who ? `${base} - ${who}.pdf` : `${base}.pdf`;
}

// One artist's own Service Agreement: the PDF goes straight from the browser to storage.
export async function getArtistAgreementTicket(artistId) {
  await requireAdmin();
  const id = String(artistId).replace(/[^a-zA-Z0-9-]/g, "").slice(0, 60);
  const { data: row } = await supabaseAdmin().from("artist_quotes").select("artist_id, accepted_at").eq("artist_id", id).maybeSingle();
  if (!row) return { error: "Save the quote first." };
  if (row.accepted_at) return { error: "This quote was already accepted, so its agreement can't change." };
  const path = `agency/agreements/${id}-${Date.now()}.pdf`;
  const { data, error } = await supabaseAdmin().storage.from("artist-files").createSignedUploadUrl(path);
  if (error) return { error: error.message };
  return { path, token: data.token };
}

export async function registerArtistAgreement(artistId, path) {
  await requireAdmin();
  const id = String(artistId).replace(/[^a-zA-Z0-9-]/g, "").slice(0, 60);
  if (!String(path).startsWith(`agency/agreements/${id}-`)) return { error: "bad path" };
  const { error } = await supabaseAdmin().from("artist_quotes").update({ agreement_path: path }).eq("artist_id", id).is("accepted_at", null);
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: error.message } : { ok: true };
}

// Go back to the general agreement from Settings. The uploaded file stays in storage.
export async function removeArtistAgreement(artistId) {
  await requireAdmin();
  const id = String(artistId).replace(/[^a-zA-Z0-9-]/g, "").slice(0, 60);
  const { error } = await supabaseAdmin().from("artist_quotes").update({ agreement_path: null }).eq("artist_id", id).is("accepted_at", null);
  revalidatePath(`/admin/artists/${id}`);
  return error ? { error: error.message } : { ok: true };
}

// Agency settings: payment instructions shown after an artist accepts a quote.
export async function saveSettings(formData) {
  await requireAdmin();
  const admin = supabaseAdmin();
  const rows = ["payment_en", "payment_es"].map((key) => ({ key, value: str(formData, key, 2000), updated_at: new Date().toISOString() }));
  await admin.from("agency_settings").upsert(rows);
  revalidatePath("/admin/settings");
  redirect("/admin/settings?ok=saved");
}

// Service Agreement PDFs go straight from the browser to storage.
export async function getAgreementTicket(lang) {
  await requireAdmin();
  const L = lang === "es" ? "es" : "en";
  const path = `agency/service-agreement-${L}-${Date.now()}.pdf`;
  const { data, error } = await supabaseAdmin().storage.from("artist-files").createSignedUploadUrl(path);
  if (error) return { error: error.message };
  return { path, token: data.token };
}

export async function registerAgreement(lang, path) {
  await requireAdmin();
  const L = lang === "es" ? "es" : "en";
  if (!String(path).startsWith(`agency/service-agreement-${L}-`)) return { error: "bad path" };
  const { error } = await supabaseAdmin().from("agency_settings").upsert({ key: `agreement_${L}`, value: path, updated_at: new Date().toISOString() });
  revalidatePath("/admin/settings");
  return error ? { error: error.message } : { ok: true };
}
