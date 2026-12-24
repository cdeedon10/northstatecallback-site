// Welcome form reminder emails (Chris asked Dec 14).
// Someone pays on Stripe but doesn't send the welcome form -> we email them the link:
//   reminder 1 about a day after paying, reminder 2 about 3 days after paying. Then stop.
// Stops right away once the form is sent (matched by Stripe customer, email or phone).
// Sent from ardeonsystems@gmail.com as "Ardeon Systems" (Gmail app password), so the
// emails show in Chris's Gmail Sent folder and replies land in his inbox. No texts.
import { doneKeys, findDone } from "./welcome-done.mjs";
import { sendNextStepsOnce } from "./next-steps.mjs";

const clean = (v) => (v == null ? "" : String(v).trim());
const HOUR = 3600 * 1000;
export const SITE = "https://ardeonsystems.com";
export const PLAN_NAMES = { starter: "Starter", growth: "Growth", pro: "Pro", "starter-yearly": "Starter (yearly)", "growth-yearly": "Growth (yearly)", "pro-yearly": "Pro (yearly)", website: "Website only" };

// Which welcome page a Stripe payment link sends people to.
export function planFromRedirect(url) {
  const u = clean(url);
  if (/\/website-welcome\.html/.test(u)) return "website";
  const m = u.match(/\/welcome\.html\?(?:.*&)?plan=([a-z-]+)/);
  return m && PLAN_NAMES[m[1]] ? m[1] : "";
}

export function formLink(plan, cus) {
  const c = /^cus_[A-Za-z0-9]+$/.test(clean(cus)) ? cus : "";
  if (plan === "website") return SITE + "/website-welcome.html" + (c ? "?c=" + c : "");
  return SITE + "/welcome.html?plan=" + encodeURIComponent(plan || "growth") + (c ? "&c=" + c : "");
}

export function firstName(name) {
  const n = clean(name).split(/\s+/)[0] || "";
  // Card names are often all caps: "JOHN SMITH" -> "John".
  return n ? n[0].toUpperCase() + n.slice(1).toLowerCase() : "";
}

// Which reminder (1 or 2) is due now, or 0. state = {r1, r2} ISO times.
export function dueReminder(paidAtMs, state, nowMs) {
  const age = nowMs - paidAtMs;
  if (age > 10 * 24 * HOUR) return 0; // old payment: leave it to Chris
  if (!state.r1) return age >= 20 * HOUR ? 1 : 0;
  if (!state.r2) return age >= 68 * HOUR && nowMs - Date.parse(state.r1) >= 40 * HOUR ? 2 : 0;
  return 0;
}

// The wording. Chris must OK any change. Very simple words.
export function reminderEmail(n, { name, plan, link }) {
  const hi = name ? "Hi " + name + "," : "Hi there,";
  const web = plan === "website";
  const what = web ? "your website" : "your account";
  const after = web ? "As soon as we get it, we start on your website." : "After you send it, you'll pick a time for your setup call. We'll also email you right away (\"Got your info\", from ardeonsystems@gmail.com) with what to do next. Check spam if you don't see it.";
  const subject = n === 1 ? "One quick step so we can start" : "We still need your setup info";
  const lines = n === 1
    ? [hi, "", "Thanks for signing up with Ardeon Systems! We're ready to start on " + what + ", but we need a few answers from you first.", "", "It takes about 5 minutes:", link, "", after, "", "Questions? Just reply to this email or text (530) 999-7593.", "", "Chris", "Ardeon Systems"]
    : [hi, "", "Just checking in. We still need your setup form before we can start on " + what + ".", "", "Here's the link again (about 5 minutes):", link, "", "If something isn't working, reply here or text (530) 999-7593 and I'll help. We can also do it together over the phone.", "", "Chris", "Ardeon Systems"];
  const text = lines.join("\n");
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const html = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111">' +
    lines.map((l) => (l === link ? '<p><a href="' + link + '" style="display:inline-block;background:#0d8a7d;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Fill out my setup form</a><br><span style="font-size:13px;color:#555">' + esc(link) + "</span></p>" : l ? esc(l) + "<br>" : "<br>")).join("") + "</div>";
  return { subject, text, html };
}

// One run. deps: { stripe(path) -> json, ghlDone({email, phone}) -> bool, done store, state store, send({to, subject, text, html}), now, start, testTo, live, log }
export async function runReminders(deps) {
  const { stripe, ghlDone, doneStore, stateStore, send, log = console.log } = deps;
  const now = deps.now || Date.now();
  const since = Math.floor(Math.max(Date.parse(deps.start), now - 11 * 24 * HOUR) / 1000);
  const report = [];
  const links = {};
  const plinks = await stripe("/v1/payment_links?limit=100");
  for (const l of plinks.data || []) {
    const plan = planFromRedirect(l.after_completion && l.after_completion.redirect && l.after_completion.redirect.url);
    if (plan) links[l.id] = plan;
  }
  let url = "/v1/checkout/sessions?status=complete&limit=100&created[gte]=" + since + "&expand[]=data.subscription";
  const sessions = (await stripe(url)).data || [];
  for (const s of sessions) {
    const plan = links[s.payment_link];
    if (!plan) continue;
    const cd = s.customer_details || {};
    const who = { session: s.id, cus: s.customer, email: clean(cd.email), plan };
    const sub = s.subscription && typeof s.subscription === "object" ? s.subscription : null;
    if (sub && ["canceled", "incomplete_expired", "unpaid"].includes(sub.status)) { report.push({ ...who, skip: "subscription " + sub.status }); continue; }
    if (!who.email) { report.push({ ...who, skip: "no email" }); continue; }
    const keys = doneKeys({ cus: s.customer, email: cd.email, phones: [cd.phone] });
    const formDone = !!(await findDone(doneStore, keys));
    // Backup for the "what happens next" email, in case the welcome page never loaded.
    if (deps.nextSteps && (deps.live || deps.testTo)) {
      try { const r = await sendNextStepsOnce(s, plan, { stateStore, send, formDone, start: deps.nextStart, testTo: deps.testTo }); if (/^sent/.test(r)) report.push({ ...who, nextSteps: r }); }
      catch (e) { log("next steps email failed: " + e.message); }
    }
    if (formDone) { report.push({ ...who, skip: "form sent" }); continue; }
    if (await ghlDone({ email: cd.email, phone: cd.phone })) { report.push({ ...who, skip: "form sent (GHL)" }); continue; }
    const skey = (deps.testTo ? "test:" : "") + s.id;
    const state = (await stateStore.get(skey, { type: "json" })) || {};
    const n = dueReminder(s.created * 1000, state, now);
    if (!n) { report.push({ ...who, skip: "nothing due", state }); continue; }
    const name = firstName(cd.individual_name || (plan !== "website" ? cd.name : "") || "");
    const mail = reminderEmail(n, { name, plan, link: formLink(plan, s.customer) });
    const to = deps.testTo || who.email;
    if (deps.testTo) mail.subject = "[TEST, real one goes to " + who.email + "] " + mail.subject;
    if (!deps.live && !deps.testTo) { report.push({ ...who, wouldSend: n }); continue; }
    await send({ to, subject: mail.subject, text: mail.text, html: mail.html });
    state["r" + n] = new Date(now).toISOString();
    await stateStore.setJSON(skey, state);
    report.push({ ...who, sent: n, to });
    log("reminder " + n + " sent to " + to + " (" + plan + ", " + s.id + ")");
  }
  return report;
}
