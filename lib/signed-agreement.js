// When an artist accepts their quote: a copy of the Service Agreement with the date signed filled in,
// saved to the artist's shared files (their portal). Server-only.
import { PDFDocument, PDFTextField, StandardFonts, rgb } from "pdf-lib";
import { getDocumentProxy } from "unpdf";

// Finds the signature table: "Name", "Signature" and "Date" labels stacked in one column, and the
// "The Artist" column header to their right. Returns where to write each line (PDF points), or null.
const ROW = { name: /^(name|nombre)$/i, sig: /^(signature|firma)$/i, date: /^(date|fecha)$/i };
// Also finds date blanks: a run of underscores after "Date signed:", "signed on", "Fecha de firma"…
const DATE_CTX = /(date|fecha|signed on|firmad[oa] el)[^_]*$/i;
async function findSignatureTable(bytes) {
  const doc = await getDocumentProxy(new Uint8Array(bytes));
  let found = null;
  const blanks = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const items = (await page.getTextContent()).items
      .filter((it) => it.str && it.str.trim())
      .map((it) => ({ s: it.str.trim(), raw: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height }));
    items.forEach((it, i) => {
      for (const m of it.raw.matchAll(/_{5,}/g)) {
        // What comes before the blank: earlier in the same piece of text, or the piece just before it on the same line.
        const prev = items[i - 1] && Math.abs(items[i - 1].y - it.y) < 2 ? items[i - 1].raw : "";
        const before = `${prev} ${it.raw.slice(0, m.index)}`;
        if (DATE_CTX.test(before)) blanks.push({ page: n - 1, raw: it.raw, x: it.x, y: it.y, w: it.w, size: it.h, start: m.index, len: m[0].length });
      }
    });
    for (const d of items.filter((it) => ROW.date.test(it.s))) {
      const sig = items.find((it) => ROW.sig.test(it.s) && Math.abs(it.x - d.x) < 4 && it.y > d.y && it.y - d.y < 60);
      const name = sig && items.find((it) => ROW.name.test(it.s) && Math.abs(it.x - d.x) < 4 && it.y > sig.y && it.y - sig.y < 60);
      if (!name) continue;
      const head = items
        .filter((it) => /artist/i.test(it.s) && it.y > name.y && it.y - name.y < 60 && it.x > d.x + 100)
        .sort((a, b) => b.x - a.x)[0];
      if (head) found = { page: n - 1, x: head.x, name: name.y, sig: sig.y, date: d.y };
    }
  }
  await doc.destroy?.();
  return { table: found, blanks };
}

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
  const bytes = Buffer.from(await file.data.arrayBuffer());
  let table = null;
  let blanks = [];
  try { ({ table, blanks } = await findSignatureTable(bytes)); } catch { table = null; }
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const script = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const ink = rgb(0.12, 0.11, 0.18);

  // 0a) Date blanks ("Date signed: ______", "signed on ______"): the date, sitting on the line.
  // Width of one underscore in this document's font: from a blank that is only underscores, if there is one.
  const pure = blanks.find((b) => /^_+$/.test(b.raw.trim()));
  const uw = pure ? pure.w / pure.raw.trim().length / pure.size : 0.5;
  for (const b of blanks) {
    const pg = pdf.getPages()[b.page];
    const room = b.len * uw * b.size;
    // Count back from the end of the line: the text after the blank, measured with Helvetica and scaled to this font.
    const scale = b.w / Math.max(font.widthOfTextAtSize(safe(b.raw) || "x", b.size), 1);
    const after = font.widthOfTextAtSize(safe(b.raw.slice(b.start + b.len)), b.size) * scale;
    const x = b.x + b.w - after - room;
    const text = safe(date);
    const size = Math.max(6, Math.min(b.size - 1, (b.size - 1) * (room - 6) / font.widthOfTextAtSize(text, b.size - 1)));
    pg.drawText(text, { x: x + 3, y: b.y + 2, size, font, color: ink });
  }

  // 0b) The signature table: their name, signature and the date in "The Artist" column.
  if (table) {
    const pg = pdf.getPages()[table.page];
    pg.drawText(safe(signer), { x: table.x, y: table.name, size: 11, font, color: ink });
    pg.drawText(safe(signer), { x: table.x, y: table.sig - 1, size: 14, font: script, color: rgb(0.1, 0.16, 0.45) });
    pg.drawText(safe(date), { x: table.x, y: table.date, size: 11, font, color: ink });
  }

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

  // 2) No signature table found: a line at the bottom of the last page instead.
  const pages = pdf.getPages();
  const last = pages[pages.length - 1];
  if (!table) {
  const stamp = safe(es
    ? `Firmado electrónicamente por ${signer} · Fecha de firma: ${date}`
    : `Signed electronically by ${signer} · Date signed: ${date}`);
  last.drawText(stamp, { x: 40, y: 22, size: 9, font: bold, color: rgb(0.12, 0.11, 0.18) });
  }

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

  const out = await pdf.save();
  const label = es ? `Contrato de Servicio firmado (${shortDate})` : `Signed Service Agreement (${shortDate})`;
  const path = `${artistId}/${Date.now()}-${es ? "Contrato de Servicio firmado" : "Signed Service Agreement"}.pdf`;
  const up = await admin.storage.from("artist-files").upload(path, Buffer.from(out), { contentType: "application/pdf", upsert: false });
  if (up.error) return { error: "upload" };
  const { error } = await admin.from("artist_files").insert({ artist_id: artistId, name: label, path });
  return error ? { error: "save" } : { ok: true, path };
}
