"use server";

// Comet questionnaire, admin side: start one from a template, edit it, send it to the artist.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getViewer, supabaseAdmin } from "../../lib/supabase";
import { cometTemplate, readCometEdits } from "../../lib/comet-questions";
import { sendEmail } from "../../lib/mail";
import { SITE_URL } from "../../lib/env";

async function load(formData) {
  const v = await getViewer();
  if (v.profile?.role !== "admin") redirect("/login");
  const id = String(formData.get("artist_id") || "");
  const db = supabaseAdmin();
  const { data: artist } = await db.from("artists").select("id, name, email, lang, comet_form").eq("id", id).maybeSingle();
  if (!artist) redirect("/admin");
  return { db, artist, page: `/admin/artists/${artist.id}/comet-questionnaire` };
}

const done = (page, ok) => {
  revalidatePath(page);
  revalidatePath("/dashboard");
  redirect(`${page}?ok=${ok}`);
};

// Start (or start over) from Comet Mini or Full Comet, in the artist's language.
export async function startCometForm(formData) {
  const { db, artist, page } = await load(formData);
  const lang = formData.get("lang") === "es" ? "es" : formData.get("lang") === "en" ? "en" : artist.lang;
  const form = cometTemplate(String(formData.get("kind") || "mini"), lang);
  await db.from("artists").update({ comet_form: form }).eq("id", artist.id);
  done(page, "cq_started");
}

export async function saveCometForm(formData) {
  const { db, artist, page } = await load(formData);
  if (!artist.comet_form) redirect(page);
  const form = readCometEdits(formData, artist.comet_form);
  await db.from("artists").update({ comet_form: form }).eq("id", artist.id);
  if (formData.get("then") === "send") return send(db, artist, form, page);
  done(page, "saved");
}

async function send(db, artist, form, page) {
  const sent = { ...form, sent_at: new Date().toISOString() };
  await db.from("artists").update({ comet_form: sent }).eq("id", artist.id);
  let ok = "cq_sent";
  if (artist.email) {
    const es = form.lang === "es";
    const link = `${SITE_URL()}/dashboard/comet`;
    const subject = es ? "Tu cuestionario de Comet · Seeing Stars Agency" : "Your Comet questionnaire · Seeing Stars Agency";
    const lead = es
      ? `Hola ${artist.name}, para planear tu contenido necesitamos conocerte un poco más. Responde tu cuestionario de Comet aquí:`
      : `Hi ${artist.name}, to plan your content we'd love to know you a little better. Please fill in your Comet questionnaire here:`;
    const res = await sendEmail({
      to: artist.email,
      subject,
      text: `${lead}\n\n${link}`,
      html: `<p>${lead.replace(/[<>&]/g, "")}</p><p><a href="${link}">${es ? "Abrir el cuestionario" : "Open the questionnaire"}</a></p>`,
    });
    if (res.error) ok = "cq_sent_noemail";
  } else ok = "cq_sent_noemail";
  done(page, ok);
}

// Remove it, so the artist no longer sees it (answers included).
export async function deleteCometForm(formData) {
  const { db, artist, page } = await load(formData);
  await db.from("artists").update({ comet_form: null }).eq("id", artist.id);
  done(page, "cq_deleted");
}
