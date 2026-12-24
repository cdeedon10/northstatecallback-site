// "What happens next" email (Chris yes Dec 16) + welcome form prefill.
// Right after someone pays, Stripe sends them to the welcome page with ?session_id=cs_...
// The page asks /api/checkout-info for the name, email and cell they typed at checkout
// (so they type less, and the form matches the payment). The same call sends the
// "what happens next" email once. The daily reminder run sends it too, if the page never loaded.
// Sent from ardeonsystems@gmail.com as "Ardeon Systems". Chris must OK any wording change.
import { formLink, firstName, PLAN_NAMES } from "./reminders.mjs";

const clean = (v) => (v == null ? "" : String(v).trim());
const DAY = 24 * 3600 * 1000;

export const isSession = (id) => /^cs_(live|test)_[A-Za-z0-9]+$/.test(clean(id));

// Card names are often all caps ("JOHN SMITH"): make them "John Smith". Normal names stay as typed.
export function niceName(name) {
  const n = clean(name);
  if (!n || n !== n.toUpperCase()) return n;
  return n.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
}

// What the welcome page may fill in. Only for a paid checkout from the last 14 days.
export function prefillFrom(session, now = Date.now()) {
  if (!session || session.status !== "complete") return null;
  if (now - session.created * 1000 > 14 * DAY) return null;
  const cd = session.customer_details || {};
  // Only the person's own name. When a link collects a business name, Stripe puts the BUSINESS in cd.name.
  // The business name they typed at checkout fills "Business name" so it isn't asked twice (they can still change it).
  return { name: niceName(cd.individual_name), email: clean(cd.email), phone: clean(cd.phone), business: clean(cd.business_name) };
}

// The wording. Very simple words, nothing promised that isn't true.
export function nextStepsEmail({ name, plan, link, formDone }) {
  const base = clean(plan).replace(/-yearly$/, "");
  const hi = name ? "Hi " + name + "," : "Hi there,";
  const L = [];
  if (base === "website") {
    L.push(hi, "", "Thanks for signing up with Ardeon Systems! Here's what happens next.", "");
    L.push("WHAT YOU DO");
    if (!formDone) L.push("- Fill out the short form about your business (about 5 minutes):", link);
    else L.push("- Nothing right now. We have your form. Thank you!");
    L.push("", "WHAT WE DO");
    L.push("- Build your website and send you a preview link.");
    L.push("- Make any changes you want. It goes live when you say OK.");
    L.push("- Connect your web address with you when you say go (it stays in your name).");
  } else {
    const site = base === "growth" || base === "pro";
    L.push(hi, "", "Thanks for signing up with Ardeon Systems! Here's what happens next.", "");
    L.push("WHAT YOU DO");
    if (!formDone) L.push("1. Fill out the setup form and pick a time for your setup call (about 5 minutes):", link);
    else L.push("1. Pick a time for your setup call, if you haven't yet:", link);
    L.push("2. When your account is ready, we email you. Open that email on your phone, make your password, and do a quick ID check (have your driver's license with you). That is what turns on your new business number. Building your account is not instant. If you sign up late at night or on a weekend, it can be the next day. Look for two emails: \"Activate Your Account | Ardeon Systems\" and \"Your account is ready. Next: your ID check\". Check your spam folder if you don't see them.");
    L.push("3. Watch for an email from Google. Just tap Approve. It makes us a manager on your Google listing. You stay the owner.");
    L.push("", "WHAT WE DO");
    L.push("- Set up your new business number. Calls to it ring your cell." + (base === "pro" ? " If you miss one, your AI receptionist takes a message." : ""));
    if (site) L.push("- Build your new website. You see a preview first. It goes live when you say OK.");
    L.push("- Send in the texting sign-up the same day as your call.");
    L.push("", "WHEN THINGS TURN ON");
    L.push("- Your new number" + (base === "pro" ? " and AI receptionist work" : " works") + " the day of your setup call.");
    L.push("- Automatic texts start after the phone companies approve you. That usually takes 1 to 3 weeks, and the timing is up to them. We test it with a real call before we tell you it's on.");
  }
  L.push("", "Questions? Just reply to this email or text (530) 999-7593.", "", "Chris", "Ardeon Systems");
  const subject = "What happens next" + (PLAN_NAMES[clean(plan)] ? " with your " + PLAN_NAMES[clean(plan)] + " plan" : "");
  const text = L.join("\n");
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const btn = base === "website" ? "Fill out my form" : formDone ? "Pick my call time" : "Fill out my setup form";
  const html = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111">' +
    L.map((l) => (l === link ? '<p><a href="' + link + '" style="display:inline-block;background:#0d8a7d;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">' + btn + '</a></p>'
      : /^[A-Z ]+$/.test(l) && l.length > 3 ? "<b>" + esc(l) + "</b><br>" : l ? esc(l) + "<br>" : "<br>")).join("") + "</div>";
  return { subject, text, html };
}

// Send the email once per checkout. deps: { stateStore, send, done(bool), test } . Returns what happened.
export async function sendNextStepsOnce(session, plan, deps) {
  if (!session || session.status !== "complete" || !plan) return "skip: not a paid welcome checkout";
  const cd = session.customer_details || {};
  if (!clean(cd.email)) return "skip: no email";
  const start = Date.parse(deps.start || "2026-12-16T00:00:00Z");
  if (session.created * 1000 < start) return "skip: before start";
  if (Date.now() - session.created * 1000 > 3 * DAY) return "skip: old payment";
  const key = (deps.testTo ? "test:" : "") + "next:" + session.id;
  if (await deps.stateStore.get(key, { type: "json" })) return "skip: already sent";
  // Write first, so two calls at the same moment can't both send.
  await deps.stateStore.setJSON(key, { at: new Date().toISOString(), sending: true });
  const name = firstName(cd.individual_name || (plan !== "website" ? cd.name : "") || "");
  const mail = nextStepsEmail({ name, plan, link: formLink(plan, session.customer), formDone: !!deps.formDone });
  const to = deps.testTo || cd.email;
  if (deps.testTo) mail.subject = "[TEST, real one goes to " + cd.email + "] " + mail.subject;
  try { await deps.send({ to, subject: mail.subject, text: mail.text, html: mail.html }); }
  catch (e) { await deps.stateStore.delete(key); throw e; }
  await deps.stateStore.setJSON(key, { at: new Date().toISOString(), to });
  return "sent to " + to;
}
