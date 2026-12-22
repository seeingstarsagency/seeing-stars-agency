// Admin pages are only for Seeing Stars Agency, in English.
import { redirect } from "next/navigation";
import { getViewer } from "../../lib/supabase";
import { StarIcon } from "../ui";
import Toaster from "./Toaster";

export async function requireAdminPage() {
  const v = await getViewer();
  if (!v.user) redirect("/login");
  if (v.profile?.role !== "admin") redirect("/dashboard");
  return v;
}

export function AdminShell({ children }) {
  return (
    <div className="app">
      <header className="apphead apphead--dark">
        <div className="apphead__inner">
          <a href="/admin" className="apphead__logo">
            <StarIcon size={28} />
            <span className="disp"><span className="it">Seeing Stars</span> Agency</span>
            <span className="badge">Admin</span>
          </a>
          <div className="apphead__right">
            <a href="/admin">Artists</a>
            <a href="/admin/requests">New requests</a>
            <a href="/admin/help">Help messages</a>
            <a href="/admin/artists/new">+ New artist</a>
            <a href="/admin/settings">Settings</a>
            <a href="/questionnaire" target="_blank" rel="noopener noreferrer">Find your package ↗</a>
            <a href="/" target="_blank" rel="noopener noreferrer">View site</a>
            <form action="/auth/logout" method="post"><button type="submit" className="linkbtn">Log out</button></form>
          </div>
        </div>
      </header>
      <main className="container">{children}</main>
      <Toaster />
    </div>
  );
}

export const OK_MSG = {
  created: "Artist created. No invitation was sent.",
  invited: "Done: we emailed the artist a link to create their password.",
  invite_failed: "The artist was created, but the invitation failed (does that email already have an account?). You can resend it below.",
  saved: "Changes saved.",
  new_quote: "New quote started. The accepted one is under Past quotes. Edit this one, save it and send it.",
  cq_started: "Questionnaire created. Edit the questions below, then send it.",
  cq_sent: "Sent. It's on their dashboard, and we emailed them the link.",
  cq_sent_noemail: "Sent. It's on their dashboard, but the email didn't go out, so let them know.",
  cq_deleted: "Questionnaire removed.",
  road_saved: "Road to Release saved. The artist sees it in their dashboard.",
  song_added: "Song added. It now has its own steps below.",
  song_deleted: "Song deleted, with its steps.",
  uploaded: "File uploaded.",
  paid_invited: "Payment marked as paid. Their quote was accepted, so we sent them the dashboard invitation.",
  intake: "Questionnaire saved. The starting point and progress were updated from the answers.",
  no_email: "This artist has no email yet. Add it in \u201cArtist details\u201d to send the invitation.",
};
