import { notFound } from "next/navigation";
import { AdminShell, requireAdminPage } from "../../../shell";
import { loadArtist } from "../../../../../lib/artist-data";
import CometPriceCalculator from "../CometPriceCalculator";
import { cometStartingQuote, normalizeCometQuote, cometNextSong } from "../../../../../lib/comet-pricing";

export const metadata = { title: "Comet price · Admin | Seeing Stars Agency" };
export const dynamic = "force-dynamic";

const btn = { textDecoration: "none", display: "inline-flex", alignItems: "center" };

export default async function AdminCometPrice({ params }) {
  const { supabase } = await requireAdminPage();
  const { id } = await params;
  const data = await loadArtist(supabase, id);
  if (!data) notFound();
  const { artist, songs } = data;
  const next = cometNextSong(songs || []);
  const hasComet = (artist.packages || []).includes("Comet");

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
      <section className="panel" id="comet-price">
        <h2 className="h2">Comet price</h2>
        <p style={{ margin: "0 0 16px", fontSize: 15 }}>
          Only you see this. Pick a plan or build the stages yourself (one per release, plus Orbit check-ins), adjust the prices and save. The artist&rsquo;s version shows each stage and what it gives them, not your task list. Each artist keeps their own Comet quote.
        </p>
        <CometPriceCalculator
          artistId={artist.id}
          artistName={artist.name}
          initial={normalizeCometQuote(artist.comet_quote, cometStartingQuote(songs || []))}
          firstRelease={next ? next.label : ""}
          savedAt={artist.comet_quote_updated_at || null}
          saved={!!artist.comet_quote}
          lang={artist.lang}
        />
      </section>
    </AdminShell>
  );
}
