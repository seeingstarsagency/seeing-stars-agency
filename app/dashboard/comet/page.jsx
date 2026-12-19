import { redirect } from "next/navigation";
import { getViewer } from "../../../lib/supabase";
import { cometSections } from "../../../lib/comet-questions";
import { AppHeader, LogoutButton } from "../../ui";
import { FormSections } from "../../form-fields";
import { saveCometAnswers } from "./actions";

export const metadata = { title: "Comet questionnaire | Seeing Stars Agency" };
export const dynamic = "force-dynamic";

const TXT = {
  en: {
    kicker: "Comet · your content", title: "Your Comet questionnaire",
    lead: "Tell us about your song and how you like to show up online, so we can come up with content ideas and a plan for you. About 10 minutes, and there are no wrong answers.",
    send: "Send my answers", update: "Update my answers", back: "← Back to your dashboard",
    done: "Thanks! We got your answers. You can still change them below.", error: "Something went wrong. Please try again.",
    preview: "This is what the artist sees. Only they can send it.",
  },
  es: {
    kicker: "Comet · tu contenido", title: "Tu cuestionario de Comet",
    lead: "Cuéntanos sobre tu canción y cómo te gusta mostrarte en redes, para crear ideas de contenido y un plan para ti. Unos 10 minutos, y no hay respuestas incorrectas.",
    send: "Enviar mis respuestas", update: "Actualizar mis respuestas", back: "← Volver a tu panel",
    done: "¡Gracias! Recibimos tus respuestas. Todavía puedes cambiarlas abajo.", error: "Algo salió mal. Inténtalo de nuevo.",
    preview: "Esto es lo que ve el artista. Solo el artista puede enviarlo.",
  },
};

// The Comet questionnaire the agency sent the artist (written per artist in the admin).
export default async function CometQuestionnaire({ searchParams }) {
  const { user, profile, supabase } = await getViewer();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const isAdmin = profile?.role === "admin";
  const artistId = isAdmin ? sp?.artist : profile?.artist_id;
  if (!artistId) redirect(isAdmin ? "/admin" : "/dashboard");

  const { data: artist } = await supabase.from("artists").select("id, name, comet_form").eq("id", artistId).maybeSingle();
  const form = artist?.comet_form;
  // Artists only see it once it's sent.
  if (!form || (!isAdmin && !form.sent_at)) redirect(isAdmin ? `/admin/artists/${artistId}/comet-questionnaire` : "/dashboard");

  const lang = form.lang === "es" ? "es" : "en";
  const t = TXT[lang];
  const back = isAdmin ? `/admin/artists/${artistId}/comet-questionnaire` : "/dashboard";

  return (
    <div className="app app--lined">
      <AppHeader lang={lang} path={isAdmin ? `/dashboard/comet?artist=${artistId}` : "/dashboard/comet"} dark badge={isAdmin ? "Admin preview" : null} right={<><span>{artist.name}</span><LogoutButton lang={lang} /></>} />
      <main className="container narrow" style={{ gap: 24 }}>
        <a href={back}>{isAdmin ? "← Back to the admin" : t.back}</a>
        <div>
          <div className="kicker">{t.kicker}</div>
          <h1 className="h1">{t.title}</h1>
          <p className="lead">{t.lead}</p>
        </div>
        {isAdmin && <div className="alert" role="status">{t.preview}</div>}
        {sp?.ok === "1" && <div className="alert alert--ok" role="status">{t.done}</div>}
        {sp?.error && <div className="alert" role="alert">{t.error}</div>}
        <form action={saveCometAnswers} className="stack" style={{ gap: 28 }}>
          <fieldset disabled={isAdmin} style={{ border: 0, padding: 0, margin: 0, display: "contents" }}>
            <FormSections sections={cometSections(form)} lang={lang} values={form.answers || {}} optional />
            <div>
              <button type="submit" className="btn btn--accent">{form.answered_at ? t.update : t.send}</button>
            </div>
          </fieldset>
        </form>
      </main>
    </div>
  );
}
