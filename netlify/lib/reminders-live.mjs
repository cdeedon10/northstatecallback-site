// Real Stripe, GHL, Netlify Blobs and Gmail for the reminder emails.
// Netlify secrets (never in this repo):
//   STRIPE_KEY          Stripe restricted key, READ only: Checkout Sessions, Payment Links, Subscriptions
//   GMAIL_APP_PASSWORD  Google app password for ardeonsystems@gmail.com
//   GHL_TOKEN           already there (welcome form copy)
// Switches:
//   REMINDERS_ON=yes        really email clients (off = only logs what it would send)
//   REMINDER_TEST_TO=addr   send every reminder to this address instead (testing)
//   REMINDER_SAMPLE_TO=addr  first run emails ONE sample reminder there (proves Gmail works)
//   REMINDERS_START=ISO     ignore payments before this time (default 2026-12-15)
//   NEXT_STEPS_OFF=yes      stop the "what happens next" email (../lib/next-steps.mjs)
//   NEXT_STEPS_START=ISO    no "what happens next" email for payments before this (default 2026-12-16)
import { openStore } from "./welcome-done.mjs";
import { runReminders, reminderEmail, formLink } from "./reminders.mjs";
import { phoneKey } from "./welcome-done.mjs";

const GHL = "https://services.leadconnectorhq.com";
const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";

export async function stripe(path) {
  const r = await fetch("https://api.stripe.com" + path, { headers: { Authorization: "Bearer " + process.env.STRIPE_KEY } });
  const j = await r.json();
  if (!r.ok) throw new Error("Stripe " + path.split("?")[0] + " " + r.status + " " + JSON.stringify(j.error || j).slice(0, 200));
  return j;
}

async function ghlDone({ email, phone }) {
  const token = process.env.GHL_TOKEN;
  if (!token) return false;
  const qs = [];
  if (email) qs.push("email=" + encodeURIComponent(email));
  if (phoneKey(phone)) qs.push("number=" + encodeURIComponent(phoneKey(phone)));
  for (const q of qs) {
    try {
      const r = await fetch(GHL + "/contacts/search/duplicate?locationId=" + LOCATION() + "&" + q, { headers: { Authorization: "Bearer " + token, Version: "2021-07-28", Accept: "application/json" } });
      const j = await r.json();
      const tags = (j.contact && j.contact.tags) || [];
      if (tags.includes("welcome-form") || tags.includes("website-form")) return true;
    } catch (e) { console.log("GHL check failed: " + e.message); }
  }
  return false;
}

export async function gmailSend({ to, subject, text, html }) {
  const nodemailer = (await import("nodemailer")).default;
  const user = process.env.GMAIL_USER || "ardeonsystems@gmail.com";
  const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass: String(process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "") } });
  await t.sendMail({ from: { name: "Ardeon Systems", address: user }, to, subject, text, html });
}

export async function runLive() {
  try { const r = await sendSampleOnce(); if (r) console.log(JSON.stringify(r)); } catch (e) { console.log("sample email failed: " + e.message); }
  if (!process.env.STRIPE_KEY || !process.env.GMAIL_APP_PASSWORD) {
    console.log("reminders: STRIPE_KEY or GMAIL_APP_PASSWORD not set yet, nothing to do");
    return [{ skip: "not set up" }];
  }
  return runReminders({
    stripe, ghlDone, send: gmailSend,
    doneStore: await openStore("welcome-done"),
    stateStore: await openStore("welcome-reminders"),
    start: process.env.REMINDERS_START || "2026-12-15T00:00:00Z",
    testTo: process.env.REMINDER_TEST_TO || "",
    live: process.env.REMINDERS_ON === "yes",
    nextSteps: process.env.NEXT_STEPS_OFF !== "yes",
    nextStart: process.env.NEXT_STEPS_START,
  });
}

// One-time proof that Gmail sending works: if REMINDER_SAMPLE_TO is set, the first run
// emails one sample reminder there (marked [SAMPLE]) and never again.
export async function sendSampleOnce() {
  const to = process.env.REMINDER_SAMPLE_TO;
  if (!to || !process.env.GMAIL_APP_PASSWORD) return null;
  const store = await openStore("welcome-reminders");
  if (await store.get("sample-sent", { type: "json" })) return null;
  const m = reminderEmail(1, { name: "Chris", plan: "growth", link: formLink("growth", "") });
  await gmailSend({ to, subject: "[SAMPLE] " + m.subject, text: m.text, html: m.html });
  await store.setJSON("sample-sent", { at: new Date().toISOString(), to });
  return { sample: "sent to " + to };
}
