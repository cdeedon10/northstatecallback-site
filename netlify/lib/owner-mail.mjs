// The email the owner gets once their account is built: make your password, then do the ID check
// (the link opens the ID step of their setup page). Sent once per client (record in Blobs store "owner-mail", key "m-<contactId>"), from ardeonsystems@gmail.com.
// Never sent to test contacts (tag test-contact, or an email with "+test" / "example"). Off switch: OWNER_MAIL_OFF=yes.
// (Paying leads straight to the welcome form, so there is no separate "here is your setup link" email.)
// Wording needs Chris's OK before it goes live.
import { planFromTags, stepsFor, doneTag, okTag } from "./start-page.mjs";
import { stepsNow } from "./start-email.mjs";
const clean = (v) => (v == null ? "" : String(v).trim());
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const BTN = "display:inline-block;background:#0d8a7d;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold";

// lines: plain strings. {btn, href} = a button. Returns text + html.
function build(lines) {
  const text = lines.map((l) => (typeof l === "string" ? l : l.img ? "[Picture: " + l.alt + " " + l.img + "]" : l.btn + ": " + l.href)).join("\n");
  const html = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111">' + lines.map((l) => {
    if (typeof l !== "string" && l.img) return '<p><img src="' + esc(l.img) + '" width="480" alt="' + esc(l.alt || "") + '" style="max-width:100%;height:auto;border:1px solid #ddd;border-radius:8px"></p>';
    if (typeof l !== "string") return '<p><a href="' + esc(l.href) + '" style="' + BTN + '">' + esc(l.btn) + '</a><br><span style="font-size:13px;color:#555">' + esc(l.href) + "</span></p>";
    return l ? esc(l) + "<br>" : "<br>";
  }).join("") + "</div>";
  return { text, html };
}

const OWED_WORDS = { google: "Give access to my Google listing", domain: "Check I can sign in to my web address", photos: "Send my job photos" };
export function idEmail({ name, business, link, tags = [] }) {
  const base = link.replace(/&s=idcheck$/, "");
  const owed = stepsNow(stepsFor(planFromTags(tags), tags, "")).filter((id) => !tags.includes(doneTag(id)) && !tags.includes(okTag(id)));
  const tail = owed.length
    ? ['When it says "Verified," the ID check is done. These are still open, a minute or two each:', ...owed.map((id) => ({ btn: OWED_WORDS[id], href: base + "&s=" + id })), "", "Then I set up your new number and calls, and I will let you know when it is ready.", ""]
    : ['When it says "Verified," you are done. Nothing else is waiting on you right now. Then I set up your new number and calls, and I will let you know when it is ready.', ""];
  const m = build([name ? "Hi " + name + "," : "Hi there,", "",
    "Your " + (business ? business + " " : "") + "account is built. Two things, in this order:", "",
    "1. Make your password.",
    'Open the email titled "Activate Your Account | Ardeon Systems" (it comes from Ardeon Systems and should already be in your inbox) and make your password. Cannot find it? Check your spam folder, or tap "Forgot password?" on the login page.', "",
    "2. Do your quick ID check.",
    "The phone company needs to know a real person owns your new business number. Only you can do it, because it is your face and your ID. Have your driver's license (or other photo ID) next to you, then open this on your phone:",
    { btn: "Start my ID check", href: link }, "",
    'On that page: tap "1. Log in first" and log in. Come back to the page, then tap "2. Open my ID check".',
    'Hold your phone upright, scroll down, and tap the blue "Complete verification" button. It looks like this:',
    { img: "https://ardeonsystems.com/media/id-check-phone.png", alt: "The ID check page on a phone with the blue Complete verification button near the bottom." },
    "Page looks squeezed? Turn your phone sideways, or use a computer.", "",
    ...tail,
    "Questions? Just reply to this email or text (530) 999-7593.", "", "Chris", "Ardeon Systems"]);
  return { subject: "Your account is ready. Next: your ID check", ...m };
}

// "Your new website is ready to look at" (Growth, Pro, Website only). One per version (a new preview note = a new version).
// The button opens the setup page's website card (link ends &s=site); the preview link itself is never put in the email, so it stays private.
// The hourly onboarding task must NOT send its own "preview" email (key `preview`): this one replaces it.
export function siteEmail({ name, business, link, again }) {
  const m = build([name ? "Hi " + name + "," : "Hi there,", "",
    again ? "Your updated " + (business ? business + " " : "") + "website is ready to look at." : "Your new " + (business ? business + " " : "") + "website is ready to look at.", "",
    "Tap the button, open your website, and look it over on your phone or a computer. No login needed. Then tell us right on that page: \"Looks good, go ahead\" or \"I want a change.\"",
    { btn: "Look at my new website", href: link }, "",
    "Nothing goes live until you say it looks good. You get 2 rounds of changes. A round is one list of changes you send at once.", "",
    "Questions? Just reply to this email or text (530) 999-7593.", "", "Chris", "Ardeon Systems"]);
  return { subject: again ? "Your updated website is ready to look at" : "Your new website is ready to look at", ...m };
}

export const KINDS = { id: idEmail, site: siteEmail };
export const isTestAddress = (to) => /\+test|example\.|@test\./i.test(to);

// deps: { store, send({to,subject,text,html}), off, testTo, now }.
// data: { name, business, email, link, tags }. force = resend even if already sent (the Resend button).
// Returns { ok, at } or { fail, at, err } or { skip: why }. Saves the result on the client's record.
export async function sendOwnerMail(kind, id, data, deps, force = false) {
  const build_ = KINDS[kind];
  if (!build_) return { skip: "bad kind" };
  if (deps.off) return { skip: "off" };
  const to = clean(data.email);
  if (!id || !data.link || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { skip: "no email or link" };
  if ((data.tags || []).includes("test-contact") || isTestAddress(to)) return { skip: "test contact" };
  const key = "m-" + id, rk = data.version ? kind + ":" + data.version : kind;   // data.version: one email per version (website preview note id)
  const rec = (await deps.store.get(key, { type: "json" }).catch(() => null)) || {};
  if (rec[rk] && rec[rk].ok && !force) return { skip: "already sent" };
  const at = (deps.now ? deps.now() : new Date()).toISOString();
  const m = build_({ name: clean(data.name), business: clean(data.business), link: data.link, tags: data.tags || [], again: !!data.again });
  let res;
  try {
    await deps.send({ to: deps.testTo || to, subject: (deps.testTo ? "[TEST] " : "") + m.subject, text: m.text, html: m.html });
    res = { ok: true, at };
  } catch (e) {
    res = { fail: true, at, err: String((e && e.message) || e).slice(0, 80) };
  }
  rec[rk] = res;
  await deps.store.setJSON(key, rec).catch(() => {});
  return res;
}
