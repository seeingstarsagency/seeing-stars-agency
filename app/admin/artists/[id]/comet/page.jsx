import { notFound } from "next/navigation";
import ConfirmSubmit from "../../../ConfirmSubmit";
import { fmtDate } from "../../../../ui";
import { browserConfig } from "../../../../../lib/env";
import ArtistAgreement from "../ArtistAgreement";
import { startNewCometQuote } from "../../../comet-actions";
import { AdminShell, requireAdminPage } from "../../../shell";
import { loadArtist } from "../../../../../lib/artist-data";
import { planPackages } from "../../../../../lib/steps";
import CometQuotes from "../CometQuotes";
import { cometStartingQuote, normalizeCometQuote, normalizeRollout } from "../../../../../lib/comet-pricing";

export const metadata = { title: "Comet price · Admin | Seeing Stars Agency" };
export const dynamic = "force-dynamic";

const btn = { textDecoration: "none", display: "inline-flex", alignItems: "center" };

export default async function AdminCometPrice({ params }) {
  const { supabase } = await requireAdminPage();
  const { id } = await params;
  const data = await loadArtist(supabase, id);
  if (!data) notFound();
  const { artist, songs } = data;
  const hasComet = planPackages(artist.packages).includes("Comet");
  // The send record: link, agreement, acceptance and past Comet quotes (empty until the table exists).
  const { data: sendRow } = await supabase.from("comet_quotes").select("token, sent_at, expires_at, accepted_at, accepted_name, accepted_choice, agreement_path, history").eq("artist_id", id).maybeSingle();
  const history = sendRow?.history || [];
  const money = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <AdminShell>
      <a href={`/admin/artists/${artist.id}`}>← {artist.name}</a>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          <div className="kicker">{artist.email || "No email yet"}</div>
          <h1 className="h1" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            {artist.name}
            <span style={{ background: "#6F93CF", color: "#fff", border: "2px solid #1E1B2E", borderRadius: 999, padding: "4px 14px", fontSize: "0.42em", letterSpacing: ".12em", textTransform: "uppercase", lineHeight: 1.2, whiteSpace: "nowrap" }}>✦ Comet · Content &amp; campaign</span>
          </h1>
          <p className="lead" style={{ margin: 0 }}>{(artist.packages || []).join(" + ") || "No package yet"} · Language: {(artist.lang || "en").toUpperCase()}</p>
        </div>
        <div className="inline">
          <a href={`/admin/artists/${artist.id}?view=payments`} className="small-btn" style={btn}>Payments</a>
        </div>
      </div>
      {!hasComet && (
        <div className="alert" role="status">
          {artist.name} doesn&rsquo;t have Comet in their packages yet. You can still prepare and save the quote.
        </div>
      )}
      <CometQuotes
        artistId={artist.id}
        artistName={artist.name}
        initial={normalizeCometQuote(artist.comet_quote, cometStartingQuote(songs || []))}
        rollout={normalizeRollout(artist.comet_quote?.rollout)}
        savedAt={artist.comet_quote_updated_at || null}
        saved={!!artist.comet_quote?.prices}
        rolloutSaved={!!artist.comet_quote?.rollout}
        lang={artist.lang}
        hasEmail={!!artist.email}
        hasAgreement={!!sendRow?.agreement_path}
        sent={sendRow?.sent_at ? { sentAt: sendRow.sent_at, expiresAt: sendRow.expires_at, acceptedAt: sendRow.accepted_at, acceptedName: sendRow.accepted_name, acceptedChoice: sendRow.accepted_choice, link: sendRow.token ? `/quote/${sendRow.token}` : null } : null}
      />
      <section className="panel" id="comet-send">
        <h2 className="h2">Send it to the artist</h2>
        <p style={{ margin: "0 0 4px", fontSize: 15 }}>
          The one-release quote above goes by email with this agreement attached. {artist.name} accepts it online (ticks the box and types their name), their payments are created, and a signed copy with the date goes to their files.
        </p>
        <ArtistAgreement
          kind="comet"
          artistId={artist.id}
          artistName={artist.name}
          current={!!sendRow?.agreement_path}
          saved={!!artist.comet_quote?.prices}
          accepted={!!sendRow?.accepted_at}
          sb={browserConfig()}
        />
      </section>
      {sendRow?.accepted_at && (
        <section className="panel panel--yellow">
          <h2 className="h2">Doing a new Comet with {artist.name}?</h2>
          <p style={{ margin: "0 0 12px", fontSize: 15 }}>
            Start a new Comet quote. The accepted one moves to &ldquo;Past Comet quotes&rdquo; below, and its payments stay as they are.
            The prices and items above stay, so change what&rsquo;s different, save, upload the new agreement and send it like the first one.
          </p>
          <form action={startNewCometQuote}>
            <input type="hidden" name="artist_id" value={artist.id} />
            <ConfirmSubmit className="btn btn--dark btn--sm" message={`Start a new Comet quote for ${artist.name}? The accepted one moves to Past Comet quotes.`}>Start a new quote</ConfirmSubmit>
          </form>
        </section>
      )}
      {history.length > 0 && (
        <section className="panel">
          <h2 className="h2">Past Comet quotes</h2>
          <ul className="paylist">
            {history.map((h, i) => (
              <li key={h.sent_at || i} className="payrow">
                <span style={{ flex: "1 1 260px", fontSize: 15 }}>
                  <strong>{money(h.sent_total)}</strong>{h.sent_data?.release ? ` · ${h.sent_data.release}` : ""} · sent {fmtDate(h.sent_at, "en")}
                  {h.accepted_at ? ` · accepted by ${h.accepted_name} on ${fmtDate(h.accepted_at, "en")} · ${h.accepted_choice === "two" ? "2 installments" : "paid in full"}` : " · not accepted"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AdminShell>
  );
}
