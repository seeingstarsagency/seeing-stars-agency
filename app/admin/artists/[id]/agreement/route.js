import { NextResponse } from "next/server";
import { getViewer, supabaseAdmin } from "../../../../../lib/supabase";

// Admin preview of one artist's own Service Agreement PDF.
export async function GET(request, { params }) {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") return NextResponse.redirect(new URL("/login", request.url));
  const { id } = await params;
  const admin = supabaseAdmin();
  // ?kind=comet: the Comet quote's agreement.
  const table = new URL(request.url).searchParams.get("kind") === "comet" ? "comet_quotes" : "artist_quotes";
  const { data } = await admin.from(table).select("agreement_path, sent_agreement, accepted_at, history").eq("artist_id", id).maybeSingle();
  // After acceptance, show the file they accepted.
  // ?past=N: the agreement of a past quote (newest first).
  const past = new URL(request.url).searchParams.get("past");
  const path = past !== null
    ? (data?.history || [])[Number(past)]?.sent_agreement
    : (data?.accepted_at && data?.sent_agreement) || data?.agreement_path;
  if (!path) return new NextResponse("No agreement for this artist", { status: 404 });
  const { data: signed } = await admin.storage.from("artist-files").createSignedUrl(path, 120);
  if (!signed?.signedUrl) return new NextResponse("Not available", { status: 500 });
  return NextResponse.redirect(signed.signedUrl);
}
