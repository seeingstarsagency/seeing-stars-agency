// When an artist accepts their quote: a copy of the Service Agreement with the date signed filled in,
// saved to the artist's shared files (their portal). Server-only.
import { PDFDocument, PDFTextField, StandardFonts, rgb } from "pdf-lib";

// The standard PDF font only knows Western European characters.
const safe = (s) => String(s || "").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");

export async function saveSignedAgreement({ admin, artistId, artistName, agreementPath, signer, acceptedAt, lang }) {
  if (!agreementPath) return { skipped: true };
  const es = lang === "es";
  const when = new Date(acceptedAt);
  const date = when.toLocaleDateString(es ? "es-US" : "en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" });
  const time = when.toLocaleTimeString(es ? "es-US" : "en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
  const shortDate = when.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "2-digit", day: "2-digit", year: "numeric" });

  const file = await admin.storage.from("artist-files").download(agreementPath);
  if (file.error) return { error: "download" };
  const pdf = await PDFDocument.load(Buffer.from(await file.data.arrayBuffer()), { ignoreEncryption: true });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // 1) If the agreement has fillable fields, fill in the date (and the signature) where they're empty.
  try {
    const form = pdf.getForm();
    let filled = false;
    for (const f of form.getFields()) {
      if (!(f instanceof PDFTextField)) continue;
      const name = f.getName().toLowerCase();
      if (f.getText()) continue;
      if (/date|fecha/.test(name)) { f.setText(safe(date)); filled = true; }
      else if (/signature|firma|signed by|firmado/.test(name)) { f.setText(safe(signer)); filled = true; }
    }
    if (filled) form.flatten();
  } catch {
    // No form, or one pdf-lib can't read: the stamp and the record page below still show the date.
  }

  // 2) A line at the bottom of the last page.
  const pages = pdf.getPages();
  const last = pages[pages.length - 1];
  const stamp = safe(es
    ? `Firmado electrónicamente por ${signer} · Fecha de firma: ${date}`
    : `Signed electronically by ${signer} · Date signed: ${date}`);
  last.drawText(stamp, { x: 40, y: 22, size: 9, font: bold, color: rgb(0.12, 0.11, 0.18) });

  // 3) A signature record page at the end.
  const page = pdf.addPage([612, 792]);
  let y = 720;
  const line = (text, size = 12, f = font, gap = 22) => { page.drawText(safe(text), { x: 60, y, size, font: f, color: rgb(0.12, 0.11, 0.18) }); y -= gap; };
  line(es ? "Registro de firma electrónica" : "Electronic signature record", 20, bold, 40);
  line(`${es ? "Artista" : "Artist"}: ${artistName}`);
  line(`${es ? "Firmado por" : "Signed by"}: ${signer}`);
  line(`${es ? "Fecha de firma" : "Date signed"}: ${date} (${shortDate})`);
  line(`${es ? "Hora" : "Time"}: ${time} (${es ? "hora del Este, EE. UU." : "US Eastern Time"})`, 12, font, 34);
  line(es
    ? "El artista aceptó este Contrato de Servicio marcando la casilla de aceptación"
    : "The artist accepted this Service Agreement by checking the agreement box", 11, font, 16);
  line(es
    ? "y escribiendo su nombre en su página de cotización de Seeing Stars Agency."
    : "and typing their name on their Seeing Stars Agency quote page.", 11, font, 16);

  const bytes = await pdf.save();
  const label = es ? `Contrato de Servicio firmado (${shortDate})` : `Signed Service Agreement (${shortDate})`;
  const path = `${artistId}/${Date.now()}-${es ? "Contrato de Servicio firmado" : "Signed Service Agreement"}.pdf`;
  const up = await admin.storage.from("artist-files").upload(path, Buffer.from(bytes), { contentType: "application/pdf", upsert: false });
  if (up.error) return { error: "upload" };
  const { error } = await admin.from("artist_files").insert({ artist_id: artistId, name: label, path });
  return error ? { error: "save" } : { ok: true, path };
}
