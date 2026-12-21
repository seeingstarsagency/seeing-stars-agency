// Runs once a day (vercel.json). Emails artists whose second 50% is due in a week, tomorrow or today.
import { supabaseAdmin } from "../../../lib/supabase";
import { sendEmail } from "../../../lib/mail";
import { ADMIN_EMAIL, SITE_URL } from "../../../lib/env";
import { REMINDER_DAYS, addDays, isSecondHalf, reminderEmail } from "../../../lib/payment-reminders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request) {
  // Vercel sends this header by itself when CRON_SECRET exists. Nobody else can trigger the emails.
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const daysByDate = Object.fromEntries(REMINDER_DAYS.map((n) => [addDays(today, n), n]));
  const admin = supabaseAdmin();
  const [due, settings] = await Promise.all([
    admin.from("payments").select("id, description, amount, due_on, artist:artists(name, email, lang, user_id)").eq("status", "pending").in("due_on", Object.keys(daysByDate)),
    admin.from("agency_settings").select("key, value").in("key", ["payment_en", "payment_es"]),
  ]);
  const failed = due.error || settings.error;
  if (failed) {
    console.error("payment-reminders:", failed.message);
    return Response.json({ error: "Could not read the payments" }, { status: 500 });
  }
  const instructions = Object.fromEntries(settings.data.map((s) => [s.key, s.value]));

  let sent = 0;
  let errors = 0;
  for (const p of due.data.filter(isSecondHalf)) {
    if (!p.artist?.email) continue;
    const lang = p.artist.lang === "es" ? "es" : "en";
    const days = daysByDate[p.due_on];
    const res = await sendEmail({
      to: p.artist.email,
      bcc: ADMIN_EMAIL(),
      replyTo: ADMIN_EMAIL(),
      // If the daily check runs twice, Resend sends this reminder only once.
      idempotencyKey: `payment-reminder/${p.id}/${p.due_on}/${days}`,
      ...reminderEmail({ days, payment: p, artistName: p.artist.name, lang, instructions: instructions[`payment_${lang}`], link: p.artist.user_id ? `${SITE_URL()}/dashboard#payments` : "" }),
    });
    if (res.error) {
      errors++;
      console.error("payment-reminders:", p.id, res.error);
    } else sent++;
  }
  return Response.json({ sent, errors }, { status: errors ? 500 : 200 });
}
