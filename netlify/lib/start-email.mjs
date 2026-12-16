// "Got your info. Here are your setup steps" email (Chris yes Dec 16).
// Sent once per client, the moment their welcome form reaches HighLevel, so an owner who
// closes the page still has their start page link. Sent from ardeonsystems@gmail.com.
// Off switch: START_EMAIL_OFF=yes. Chris must OK any wording change.
import { firstName } from "./reminders.mjs";

const clean = (v) => (v == null ? "" : String(v).trim());

export function startEmail({ name, link }) {
  const hi = name ? "Hi " + name + "," : "Hi there,";
  const lines = [hi, "", "Thanks! We got your setup info.", "",
    "Your setup page has a few quick steps only you can do. Each one takes a minute or two:", link, "",
    "Save this email. The link always works and shows what's done. Anything you skip, we'll do together on your setup call.", "",
    "Questions? Just reply to this email or text (530) 999-7593.", "", "Chris", "Ardeon Systems"];
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return {
    subject: "Got your info. Here are your setup steps",
    text: lines.join("\n"),
    html: '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111">' +
      lines.map((l) => (l === link ? '<p><a href="' + esc(link) + '" style="display:inline-block;background:#0d8a7d;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Open my setup steps</a><br><span style="font-size:13px;color:#555">' + esc(link) + "</span></p>" : l ? esc(l) + "<br>" : "<br>")).join("") + "</div>",
  };
}

// deps: { store (Blobs), send({to,subject,text,html}), off, testTo }. Returns what happened.
export async function sendStartEmailOnce(id, data, link, deps) {
  if (deps.off) return "off";
  const to = clean(data.email);
  if (!id || !link || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return "skip: no email or link";
  const key = "start-mail-" + id;
  if (await deps.store.get(key, { type: "json" })) return "skip: already sent";
  await deps.store.setJSON(key, { at: new Date().toISOString(), sending: true });
  const m = startEmail({ name: firstName(data["owner-name"]), link });
  try {
    await deps.send({ to: deps.testTo || to, subject: (deps.testTo ? "[TEST] " : "") + m.subject, text: m.text, html: m.html });
  } catch (e) {
    await deps.store.delete(key).catch(() => {}); // let a later form try again
    throw e;
  }
  await deps.store.setJSON(key, { at: new Date().toISOString() });
  return "sent";
}
