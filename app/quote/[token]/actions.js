"use server";

import { supabaseAdmin } from "../../../lib/supabase";
import { loadQuoteByToken, quoteTable } from "../load";
import { textsFor, halves, confirmEmail, acceptedAdminEmail, cometPayLabels } from "../../../lib/quote-send";
import { sendEmail } from "../../../lib/mail";
import { ADMIN_EMAIL, SITE_URL } from "../../../lib/env";
import { saveSignedAgreement } from "../../../lib/signed-agreement";

export async function acceptQuote(token, choice, name, agreed) {
  const r = await loadQuoteByToken(token);
  if (r.state !== "open") return { state: r.state };
  const signer = String(name || "").trim().slice(0, 200);
  if (!["two", "full"].includes(choice) || !agreed || signer.length < 3) return { error: "incomplete" };

  const admin = supabaseAdmin();
  const now = new Date().toISOString();
  // Only the first acceptance counts (guards against double clicks).
  const { data: updated, error } = await admin
    .from(quoteTable(r.kind))
    .update({ accepted_at: now, accepted_name: signer, accepted_choice: choice })
    .eq("token", token)
    .is("accepted_at", null)
    .select("artist_id");
  if (error) return { error: "save" };
  if (!updated?.length) return { state: "accepted" };

  const t = textsFor(r.lang, r.kind);
  const comet = r.kind === "comet";
  const names = comet ? cometPayLabels(r.snap) : { one: "Launchpad", two: t.payTwoLabel };
  const total = Number(r.snap.total);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const [a, b] = halves(total);
  const rows = choice === "two"
    ? [
        { artist_id: r.artist.id, description: names.two[0], amount: a, due_on: today },
        { artist_id: r.artist.id, description: names.two[1], amount: b },
      ]
    : [{ artist_id: r.artist.id, description: names.one, amount: total, due_on: today }];
  await admin.from("payments").insert(rows);
  // Accepting the quote means they hired Launchpad (or Comet; Comet Mini already counts as Comet).
  const { data: a2 } = await admin.from("artists").select("packages").eq("id", r.artist.id).maybeSingle();
  const pk = a2?.packages || [];
  const has = comet ? pk.includes("Comet") || pk.includes("Comet Mini") : pk.includes("Launchpad");
  if (!has) await admin.from("artists").update({ packages: [...pk, comet ? "Comet" : "Launchpad"] }).eq("id", r.artist.id);

  // A copy of the agreement with the date signed goes to the artist's shared files.
  try {
    await saveSignedAgreement({ admin, artistId: r.artist.id, artistName: r.artist.name, agreementPath: r.quote.sent_agreement, signer, acceptedAt: now, lang: r.lang });
  } catch (e) {
    console.error("signed agreement:", e);
  }

  const link = `${SITE_URL()}/quote/${token}`;
  const adminLink = comet ? `${SITE_URL()}/admin/artists/${r.artist.id}/comet` : `${SITE_URL()}/admin/artists/${r.artist.id}?view=pricing`;
  await Promise.all([
    sendEmail({ to: ADMIN_EMAIL(), ...acceptedAdminEmail({ snap: r.snap, artistName: r.artist.name, choice, signer, adminLink }) }),
    r.artist.email
      ? sendEmail({ to: r.artist.email, replyTo: ADMIN_EMAIL(), ...confirmEmail({ snap: r.snap, artistName: r.artist.name, choice, payment: r.payment, link }) })
      : Promise.resolve(),
  ]);
  return { ok: true };
}
