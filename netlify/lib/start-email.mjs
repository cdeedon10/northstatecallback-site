// "Got your info. Here are your setup steps" email (Chris yes Dec 16).
// Sent once per client, the moment their welcome form reaches HighLevel: one email with a button for each
// step they can do right now (Google access, web address login check, job photos), plus their setup page link. Sent from ardeonsystems@gmail.com.
// Off switch: START_EMAIL_OFF=yes. Chris must OK any wording change.
import { firstName } from "./reminders.mjs";

const clean = (v) => (v == null ? "" : String(v).trim());

// Steps the owner can do right now (before their account is built), with the button words.
const NOW_STEPS = {
  google: "Give access to my Google listing",
  domain: "Check I can sign in to my web address",
  photos: "Send my job photos",
};
export const stepsNow = (steps = []) => steps.filter((s) => NOW_STEPS[s]);

export function startEmail({ name, link, steps = [] }) {
  const todo = stepsNow(steps);
  const hi = name ? "Hi " + name + "," : "Hi there,";
  const lines = [hi, "", "Thanks! We got your setup info. Next, I build your account.", ""];
  if (todo.length) {
    lines.push(todo.length === 1 ? "Here is the one thing only you can do right now. It takes a minute or two:" : "Here are the things only you can do right now. Each takes a minute or two:", "");
    for (const s of todo) lines.push({ btn: NOW_STEPS[s], href: link + (link.includes("?") ? "&" : "?") + "s=" + s });
    lines.push("");
  } else lines.push("There is nothing else for you to do right now.", "");
  lines.push("What's next: I'm building your account now. That is not instant. If you signed up late at night or on a weekend, it can be the next day. When it's ready you'll get two emails: \"Activate Your Account | Ardeon Systems\" (make your password) and \"Your account is ready. Next: your ID check\". That one needs you and your driver's license. Don't see them? Check your spam folder.", "",
    "Save this email. Your setup page always works and shows what's done:", { btn: "Open my setup page", href: link }, "",
    "Questions? Just reply to this email or text (530) 999-7593.", "", "Chris", "Ardeon Systems");
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const BTN = "display:inline-block;background:#0d8a7d;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold";
  return {
    subject: todo.length ? "Got your info. Here's what to do next" : "Got your info. Here are your setup steps",
    text: lines.map((l) => (typeof l === "string" ? l : l.btn + ": " + l.href)).join("\n"),
    html: '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111">' + lines.map((l) => (typeof l === "string"
      ? (l ? esc(l) + "<br>" : "<br>")
      : '<p><a href="' + esc(l.href) + '" style="' + BTN + '">' + esc(l.btn) + "</a></p>")).join("") + "</div>",
  };
}

// deps: { store (Blobs), send({to,subject,text,html}), off, testTo }. Returns what happened.
export async function sendStartEmailOnce(id, data, link, deps, steps = []) {
  if (deps.off) return "off";
  const to = clean(data.email);
  if (!id || !link || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return "skip: no email or link";
  const key = "start-mail-" + id;
  if (await deps.store.get(key, { type: "json" })) return "skip: already sent";
  await deps.store.setJSON(key, { at: new Date().toISOString(), sending: true });
  const m = startEmail({ name: firstName(data["owner-name"]), link, steps });
  try {
    await deps.send({ to: deps.testTo || to, subject: (deps.testTo ? "[TEST] " : "") + m.subject, text: m.text, html: m.html });
  } catch (e) {
    await deps.store.delete(key).catch(() => {}); // let a later form try again
    throw e;
  }
  await deps.store.setJSON(key, { at: new Date().toISOString() });
  return "sent";
}
