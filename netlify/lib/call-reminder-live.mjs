// Real GHL, Netlify Blobs and Gmail for the "setup call is tomorrow" email (./call-reminder.mjs).
// Netlify secrets (never in this repo): GHL_TOKEN, GMAIL_APP_PASSWORD (same as the other emails).
// Switches: CALL_REMINDERS_OFF=yes stops it. REMINDER_TEST_TO=addr sends every email there instead.
import { runCallReminders, SETUP_CALENDAR } from "./call-reminder.mjs";
import { startSecret, domainFromNotes, subAccountFromNotes } from "./start-page.mjs";
import { openStore } from "./welcome-done.mjs";
import { gmailSend } from "./reminders-live.mjs";

const API = "https://services.leadconnectorhq.com";
const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";

async function ghl(path, version = "2021-07-28") {
  const r = await fetch(API + path, { headers: { Authorization: "Bearer " + process.env.GHL_TOKEN, Version: version, Accept: "application/json" } });
  const t = await r.text();
  if (!r.ok) throw new Error("GHL " + path.split("?")[0] + " " + r.status + " " + t.slice(0, 200));
  return t ? JSON.parse(t) : {};
}

// opts: { dry: true } = only say what it would send; { now: ms } = pretend it's this time (dry only).
export async function runCallRemindersLive(opts = {}) {
  if (process.env.CALL_REMINDERS_OFF === "yes") return [{ result: "off" }];
  if (!process.env.GHL_TOKEN) return [{ result: "no GHL token" }];
  const live = !opts.dry && !!process.env.GMAIL_APP_PASSWORD;
  return runCallReminders({
    now: opts.dry && opts.now ? opts.now : Date.now(),
    live,
    testTo: process.env.REMINDER_TEST_TO || "",
    secret: startSecret(),
    location: LOCATION(),
    store: await openStore("call-reminders"),
    events: async (from, to) => (await ghl("/calendars/events?locationId=" + LOCATION() + "&calendarId=" + SETUP_CALENDAR + "&startTime=" + from + "&endTime=" + to, "2021-04-15")).events || [],
    contact: async (id) => { const r = await ghl("/contacts/" + encodeURIComponent(id)); return r.contact || r; },
    notes: async (id) => (await ghl("/contacts/" + encodeURIComponent(id) + "/notes")).notes || [],
    extraFor: (notes) => ({ ...domainFromNotes(notes), sub: subAccountFromNotes(notes) }),
    send: gmailSend,
  });
}
