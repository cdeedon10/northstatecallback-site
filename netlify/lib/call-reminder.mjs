// "Your setup call is tomorrow" email (Chris asked Dec 16).
// The day before their setup call, if the owner still has steps open on their start page,
// we email them the start page link so the call goes faster. Once per booking. Never a text.
// Only for real clients (tag "client" on the Ardeon contact); "Call back" items Chris puts on
// the same calendar are skipped because those contacts aren't clients.
// Sent between 8 AM and 7 PM Pacific, on the day before the call (Pacific dates).
import { pageInfo, isClient, startLink, LOGIN_STEPS } from "./start-page.mjs";

const clean = (v) => (v == null ? "" : String(v).trim());
export const SETUP_CALENDAR = "UlN0jTSGOfQhAuJX2lzt";

// What each step is called in the email (very simple words).
export const STEP_WORDS = {
  google: "Give us access to your Google listing",
  domain: "Check you can sign in to your web address",
  app: "Make your password and get the app",
  idcheck: "Do your quick ID check",
  line: "Save our number",
  photos: "Send a few job photos",
  stripe: "Connect Stripe so customers can pay you",
};

const ptParts = (ms) => {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  const o = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return { date: o.year + "-" + o.month + "-" + o.day, hour: Number(o.hour) };
};
export const ptDate = (ms) => ptParts(ms).date;
export const ptHour = (ms) => ptParts(ms).hour;
const nextDay = (ymd) => new Date(Date.parse(ymd + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);

export function whenText(startMs) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(startMs)) + " (Pacific time)";
}

// Is this booking due for the reminder right now?
export function dueNow(ev, nowMs) {
  if (!ev || ev.deleted) return false;
  if (/cancel|invalid|noshow|no_show/i.test(clean(ev.appointmentStatus))) return false;
  const start = Date.parse(ev.startTime);
  if (!start || start <= nowMs) return false;
  const h = ptHour(nowMs);
  if (h < 8 || h >= 19) return false;
  return ptDate(start) === nextDay(ptDate(nowMs));
}

// Steps the owner can still do before the call (locked ones don't count: they can't do them yet).
export function openSteps(info) {
  return info.steps.filter((id) => !info.done.includes(id) && !(!info.built && LOGIN_STEPS.includes(id)));
}

// The wording. Chris must OK any change.
export function callReminderEmail({ first, when, steps, link }) {
  const hi = first && first !== "there" ? "Hi " + first + "," : "Hi there,";
  const n = steps.length;
  const subject = "Your setup call is tomorrow";
  const lines = [hi, "", "Your setup call with Ardeon Systems is tomorrow, " + when + ".", "",
    "You have " + (n === 1 ? "1 quick step" : n + " quick steps") + " left. Doing " + (n === 1 ? "it" : "them") + " before the call makes the call shorter:",
    ...steps.map((s) => "- " + (STEP_WORDS[s] || s)), "", link, "",
    "Can't do one? Skip it. We'll do it together on the call.", "",
    "Questions? Just reply to this email or text (530) 999-7593.", "", "Chris", "Ardeon Systems"];
  const text = lines.join("\n");
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const html = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111">' +
    lines.map((l) => (l === link ? '<p><a href="' + esc(link) + '" style="display:inline-block;background:#0d8a7d;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Open my steps</a><br><span style="font-size:13px;color:#555">' + esc(link) + "</span></p>" : l ? esc(l) + "<br>" : "<br>")).join("") + "</div>";
  return { subject, text, html };
}

// One run. deps: { events(startMs, endMs), contact(id), notes(id), send({to,subject,text,html}), store (Blobs), secret, location, now, live, testTo, extraFor(notes) }
// Returns a list of { id, result } with no personal details (safe to show/log).
export async function runCallReminders(d) {
  const now = d.now || Date.now();
  const out = [];
  const evs = await d.events(now, now + 2 * 86400000);
  for (const ev of evs) {
    if (!dueNow(ev, now)) continue;
    const key = "call-" + ev.id;
    if (await d.store.get(key, { type: "json" })) { out.push({ id: ev.id, result: "already sent" }); continue; }
    let contact;
    try { contact = await d.contact(ev.contactId); } catch (e) { out.push({ id: ev.id, result: "contact error" }); continue; }
    if (!isClient(contact, d.location)) { out.push({ id: ev.id, result: "not a client" }); continue; }
    const to = clean(contact.email);
    if (!to) { out.push({ id: ev.id, result: "no email" }); continue; }
    let extra = {};
    try { extra = d.extraFor(await d.notes(contact.id)); } catch (e) { /* fine: no domain / sub-account info */ }
    const info = pageInfo(contact, "", extra);
    const steps = openSteps(info);
    if (!steps.length) { out.push({ id: ev.id, result: "all steps done" }); continue; }
    const m = callReminderEmail({ first: info.first, when: whenText(Date.parse(ev.startTime)), steps, link: startLink(d.secret, contact.id, info.l) });
    if (!d.live) { out.push({ id: ev.id, result: "would send (" + steps.join(",") + ")" }); continue; }
    await d.send({ to: d.testTo || to, subject: (d.testTo ? "[TEST] " : "") + m.subject, text: m.text, html: m.html });
    await d.store.setJSON(key, { at: new Date(now).toISOString(), steps });
    out.push({ id: ev.id, result: "sent (" + steps.join(",") + ")" + (d.testTo ? " to test address" : "") });
  }
  return out;
}
