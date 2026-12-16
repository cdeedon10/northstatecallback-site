// Real GHL, Netlify Blobs and Gmail for the "setup call is tomorrow" email (./call-reminder.mjs).
// Netlify secrets (never in this repo): GHL_TOKEN, GMAIL_APP_PASSWORD (same as the other emails).
// Switches: CALL_REMINDERS_OFF=yes stops it. REMINDER_TEST_TO=addr sends every email there instead.
import { runCallReminders, SETUP_CALENDAR } from "./call-reminder.mjs";
import { startSecret, domainFromNotes, subAccountFromNotes } from "./start-page.mjs";
import { openStore } from "./welcome-done.mjs";
import { gmailSend } from "./reminders-live.mjs";

const API = "https://services.leadconnectorhq.com";
const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";

async function ghl(path, body) {
  const r = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + process.env.GHL_TOKEN, Version: "2021-07-28", Accept: "application/json", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error("GHL " + path.split("?")[0] + " " + r.status + " " + t.slice(0, 200));
  return t ? JSON.parse(t) : {};
}

// The contact's appointment list gives times like "2026-12-17 15:00:00" in the account's time zone (Pacific).
export function pacificWallToIso(s) {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return String(s || "");
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(String(s))) return String(s); // already has a zone
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const o = Object.fromEntries(f.formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const asPt = Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute);
  return new Date(guess + (guess - asPt)).toISOString();
}

// Setup Call bookings of our clients (clients added in the last 90 days). Uses only contact reads
// (the site's GHL key can't read calendars directly).
async function clientBookings(cache) {
  const r = await ghl("/contacts/search", { locationId: LOCATION(), pageLimit: 100, filters: [{ field: "tags", operator: "eq", value: "client" }] });
  const out = [];
  for (const c of r.contacts || []) {
    if (Date.now() - Date.parse(c.dateAdded || 0) > 90 * 86400000) continue;
    cache[c.id] = c;
    let evs = [];
    try { evs = (await ghl("/contacts/" + c.id + "/appointments")).events || []; } catch (e) { console.log("call reminders: appointments " + e.message.split(" ").slice(0, 3).join(" ")); continue; }
    for (const e of evs) if (e.calendarId === SETUP_CALENDAR) out.push({ ...e, contactId: c.id, startTime: pacificWallToIso(e.startTime) });
  }
  return out;
}

// opts: { dry: true } = only say what it would send; { now: ms } = pretend it's this time (dry only).
export async function runCallRemindersLive(opts = {}) {
  if (process.env.CALL_REMINDERS_OFF === "yes") return [{ result: "off" }];
  if (!process.env.GHL_TOKEN) return [{ result: "no GHL token" }];
  const cache = {};
  const live = !opts.dry && !!process.env.GMAIL_APP_PASSWORD;
  return runCallReminders({
    now: opts.dry && opts.now ? opts.now : Date.now(),
    live,
    testTo: process.env.REMINDER_TEST_TO || "",
    secret: startSecret(),
    location: LOCATION(),
    store: await openStore("call-reminders"),
    events: () => clientBookings(cache),
    contact: async (id) => { if (cache[id]) return cache[id]; const r = await ghl("/contacts/" + encodeURIComponent(id)); return r.contact || r; },
    notes: async (id) => (await ghl("/contacts/" + encodeURIComponent(id) + "/notes")).notes || [],
    extraFor: (notes) => ({ ...domainFromNotes(notes), sub: subAccountFromNotes(notes) }),
    send: gmailSend,
  });
}
