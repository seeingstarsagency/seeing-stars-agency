import { notFound } from "next/navigation";
import { AdminShell, requireAdminPage } from "../../../../shell";
import { loadArtist } from "../../../../../../lib/artist-data";
import AstroHeader from "../../AstroHeader";
import AstroPriceCalculator from "../../AstroPriceCalculator";
import { astroStartingQuote, normalizeAstroQuote } from "../../../../../../lib/astro-pricing";

export const metadata = { title: "Astro price · Admin | Seeing Stars Agency" };
export const dynamic = "force-dynamic";

const btn = { textDecoration: "none", display: "inline-flex", alignItems: "center" };

// Astro price on its own page, opened from the "Money" boxes on the artist page (like Comet price).
export default async function AdminAstroPrice({ params }) {
  const { supabase } = await requireAdminPage();
  const { id } = await params;
  const data = await loadArtist(supabase, id);
  if (!data) notFound();
  const { artist, rows, photoUrl } = data;
  const hasAstro = artist.monthly_member || (artist.packages || []).includes("Astro");

  return (
    <AdminShell>
      <AstroHeader artist={artist} photoUrl={photoUrl} current="price" />
      <div className="inline">
        <a href={`/admin/artists/${artist.id}?view=payments`} className="small-btn" style={btn}>Payments</a>
      </div>
      {!hasAstro && (
        <div className="alert" role="status">
          {artist.name} doesn&rsquo;t have Astro in their packages yet. You can still prepare and save the quote.
        </div>
      )}
      <section className="panel" id="astro-price">
        <h2 className="h2">Astro price</h2>
        <p style={{ margin: "0 0 16px", fontSize: 15 }}>
          Only you see this. Untick what the artist already has (the first version already leaves out what their brand steps mark as done), adjust the prices and save. Each artist keeps their own Astro quote.
        </p>
        <AstroPriceCalculator
          artistId={artist.id}
          artistName={artist.name}
          initial={normalizeAstroQuote(artist.astro_quote, astroStartingQuote(rows))}
          savedAt={artist.astro_quote_updated_at || null}
          saved={!!artist.astro_quote}
          lang={artist.lang}
        />
      </section>
    </AdminShell>
  );
}
