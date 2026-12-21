// Reminders for the second half of a 50/50 payment: a week before, the day before and the day it's due.
// The daily check that sends them is app/api/payment-reminders/route.js (scheduled in vercel.json).
import { money, esc, shell, pill, firstName } from "./quote-send";

// Second halves are recognized by the wording used when the two installments are created
// (or "2nd half" / "segunda mitad" when the payment is added by hand).
const SECOND_HALF = /50% (on delivery|al entregar|before you get|antes de)|\b(2nd|second) half\b|segunda mitad/i;
export const isSecondHalf = (p) => SECOND_HALF.test(String(p?.description || ""));

export const REMINDER_DAYS = [7, 1, 0];

// "2026-12-21" plus or minus some days, without time zone surprises.
export function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// The days the reminders still have to go out, for the admin to see.
export const upcomingReminders = (due, today) => REMINDER_DAYS.map((n) => addDays(due, -n)).filter((d) => d > today);

const fmtDay = (iso, lang) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === "es" ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });

const T = {
  en: {
    subject: { 7: "Your second payment is due in a week", 1: "Your second payment is due tomorrow", 0: "Your second payment is due today" },
    hi: (n) => (n ? `Hi ${n},` : "Hi,"),
    intro: {
      7: (a, d) => `A friendly reminder that your second payment of ${a} is due in a week, on ${d}.`,
      1: (a, d) => `A friendly reminder that your second payment of ${a} is due tomorrow, ${d}.`,
      0: (a, d) => `A friendly reminder that your second payment of ${a} is due today, ${d}.`,
    },
    howToPay: "How to pay",
    memo: (m) => `Please write "${m}" in the payment memo.`,
    cta: "See my payments",
    paid: "Already sent it? Thank you! You can ignore this email.",
    questions: "Questions? Just reply to this email.",
  },
  es: {
    subject: { 7: "Tu segundo pago vence en una semana", 1: "Tu segundo pago vence mañana", 0: "Tu segundo pago vence hoy" },
    hi: (n) => (n ? `Hola, ${n}:` : "Hola:"),
    intro: {
      7: (a, d) => `Te recordamos que tu segundo pago de ${a} vence en una semana, el ${d}.`,
      1: (a, d) => `Te recordamos que tu segundo pago de ${a} vence mañana, ${d}.`,
      0: (a, d) => `Te recordamos que tu segundo pago de ${a} vence hoy, ${d}.`,
    },
    howToPay: "Cómo pagar",
    memo: (m) => `En el concepto del pago escribe "${m}".`,
    cta: "Ver mis pagos",
    paid: "¿Ya lo enviaste? ¡Gracias! Puedes ignorar este correo.",
    questions: "¿Preguntas? Responde a este correo.",
  },
};

// days: 7, 1 or 0. instructions: the "how to pay" text from Settings. link: only for artists who have a dashboard.
export function reminderEmail({ days, payment, artistName, lang, instructions, link }) {
  const L = lang === "es" ? "es" : "en";
  const t = T[L];
  const hi = t.hi(firstName(artistName));
  const intro = t.intro[days](money(payment.amount), fmtDay(payment.due_on, L));
  const memo = t.memo(`${String(payment.description).split(" · ")[0]} · ${artistName}`);
  const html = shell(`
    <h1 style="font-size:26px;line-height:1.2;margin:24px 0 10px">${esc(hi)}</h1>
    <p style="font-size:16px;line-height:1.6;margin:0 0 18px">${esc(intro)}</p>
    <div style="background:#FFF6D6;border:2px solid #1E1B2E;border-radius:16px;padding:16px 18px;margin:0 0 18px">
      <div style="font-size:15px">${esc(payment.description)}</div>
      <div style="font-size:32px;font-weight:900;line-height:1.3">${money(payment.amount)}</div>
    </div>
    ${instructions ? `<div style="border:1.5px solid #1E1B2E;border-radius:14px;padding:14px 16px;margin:0 0 18px"><div style="font-weight:700;margin-bottom:6px">${t.howToPay}</div><div style="white-space:pre-wrap;font-size:15px;line-height:1.6">${esc(instructions)}</div><div style="font-size:14px;color:#6B6778;margin-top:8px">${esc(memo)}</div></div>` : ""}
    ${link ? `<div style="margin:22px 0 18px">${pill(link, t.cta)}</div>` : ""}
    <p style="font-size:14px;line-height:1.6;margin:0 0 6px">${t.paid}</p>
    <p style="font-size:13px;line-height:1.6;color:#6B6778;margin:0">${t.questions}</p>`);
  const text = [hi, "", intro, "", `${payment.description}: ${money(payment.amount)}`, "", ...(instructions ? [`${t.howToPay}:`, instructions, memo, ""] : []), ...(link ? [`${t.cta}: ${link}`, ""] : []), t.paid, t.questions].join("\n");
  return { subject: `${t.subject[days]} ✦ Seeing Stars Agency`, html, text };
}
