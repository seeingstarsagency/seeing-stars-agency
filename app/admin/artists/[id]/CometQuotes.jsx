"use client";

import { useState } from "react";
import CometPriceCalculator from "./CometPriceCalculator";
import CometRollout from "./CometRollout";

// The two Comet quotes on one page: one release, and a full rollout that uses the same prices.
export default function CometQuotes({ artistId, artistName, initial, rollout, savedAt, saved, rolloutSaved, lang, hasEmail, sent, hasAgreement }) {
  const [q, setQ] = useState(initial);
  return (
    <>
      <section className="panel" id="comet-price">
        <h2 className="h2">Comet price · one release</h2>
        <p style={{ margin: "0 0 16px", fontSize: 15 }}>
          One quote per release, in the order the work happens: kickoff, plan, filming, editing, the content going out, and after the release. Start from Comet Mini, Comet or the 6-week Comet, untick what the artist doesn&rsquo;t need and adjust the prices. Only you see this side; the artist sees the steps, not your task list.
        </p>
        <CometPriceCalculator artistId={artistId} artistName={artistName} initial={initial} savedAt={savedAt} saved={saved} lang={lang} onQuoteChange={setQ} hasEmail={hasEmail} sent={sent} hasAgreement={hasAgreement} />
      </section>
      <section className="panel" id="comet-rollout">
        <h2 className="h2">Full rollout · several releases</h2>
        <p style={{ margin: "0 0 16px", fontSize: 15 }}>
          For an artist who wants a plan across several songs (an EP or album rollout). Set how many songs and how far apart; it estimates the content, the time and the price, using the prices above.
        </p>
        <CometRollout artistId={artistId} artistName={artistName} quote={q} initial={rollout} savedAt={savedAt} saved={rolloutSaved} lang={lang} />
      </section>
    </>
  );
}
