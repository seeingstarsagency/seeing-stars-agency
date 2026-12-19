"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getViewer, supabaseAdmin } from "../../../lib/supabase";
import { cometSections } from "../../../lib/comet-questions";
import { readAnswers } from "../../../lib/questions";
import { emailAdmin } from "../../../lib/notify";
import { SITE_URL } from "../../../lib/env";

// The artist sends (or updates) their Comet questionnaire answers.
export async function saveCometAnswers(formData) {
  const { user, profile } = await getViewer();
  if (!user || !profile?.artist_id || profile.role === "admin") redirect("/login");
  const db = supabaseAdmin();
  const { data: artist } = await db.from("artists").select("id, name, comet_form").eq("id", profile.artist_id).maybeSingle();
  const form = artist?.comet_form;
  if (!form?.sent_at) redirect("/dashboard");

  const answers = readAnswers(formData, cometSections(form));
  const first = !form.answered_at;
  const { error } = await db.from("artists").update({
    comet_form: { ...form, answers, answered_at: new Date().toISOString() },
  }).eq("id", artist.id);
  if (error) redirect("/dashboard/comet?error=1");

  if (first) {
    const link = `${SITE_URL()}/admin/artists/${artist.id}/comet-questionnaire`;
    await emailAdmin({
      subject: `${artist.name} answered their Comet questionnaire`,
      text: `${artist.name} answered their Comet questionnaire.\n\n${link}`,
      html: `<p>${String(artist.name).replace(/[<>&]/g, "")} answered their Comet questionnaire.</p><p><a href="${link}">See the answers</a></p>`,
    });
  }
  revalidatePath("/dashboard");
  revalidatePath(`/admin/artists/${artist.id}/comet-questionnaire`);
  redirect("/dashboard/comet?ok=1");
}
