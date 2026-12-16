// Spam rescue for the two welcome forms (setup-info, website-info).
// Netlify sometimes files a real form under Spam. Then its form event never runs, so no client
// gets made in HighLevel and setup quietly stalls. So the welcome pages also send a text-only
// backup copy to /api/form-backup, kept in Netlify Blobs ("form-backup"). Every 15 minutes:
//   - the form arrived normally (the welcome-done mark is newer than the backup) -> drop the backup
//   - it didn't, and it matches a real paid Stripe checkout -> run the normal welcome-form flow
//   - it didn't, and no payment matches -> HighLevel app alert to Chris (tag form-in-spam, see
//     workflow "Ardeon - Welcome form in spam - Alert Chris") with a note on what to check
// Uploaded files and the EIN are never in the backup; a rescued client's note says to look in Netlify.

import { doneKeys, findDone, phoneKey } from "./welcome-done.mjs";

export const FORMS = ["setup-info", "website-info"];
export const WAIT_MS = 10 * 60 * 1000; // give Netlify's own form event time to run first
const KEEP_MS = 7 * 24 * 3600 * 1000;
const MAX_FIELD = 4000, MAX_FIELDS = 80;
const clean = (v) => (v == null ? "" : String(v).trim());

// Only text fields, trimmed; null if it looks like junk.
export function backupFrom(form, fields) {
  if (!FORMS.includes(form)) return null;
  const data = {};
  let n = 0;
  for (const [k, v] of Object.entries(fields || {})) {
    if (typeof v !== "string" || !/^[a-z0-9-]{1,40}$/.test(k) || k === "form-name" || k === "ein") continue; // never keep an EIN here
    if (++n > MAX_FIELDS) break;
    data[k] = v.slice(0, MAX_FIELD);
  }
  if (clean(data["bot-field"])) return null;
  if (!doneKeys({ email: data.email, phones: [data.cell] }).length) return null;
  return { form, data };
}

export async function saveBackup(store, entry, now = Date.now()) {
  const key = "b-" + now + "-" + Math.random().toString(36).slice(2, 8);
  await store.setJSON(key, { ...entry, at: new Date(now).toISOString() });
  return key;
}

// A paid checkout that belongs to this form: its own session/customer id (paid-ref, from the
// Stripe redirect), or the same email or cell. sessions = Stripe checkout sessions (status complete).
export function matchPayment(data, sessions) {
  const ref = clean(data["paid-ref"]);
  const email = clean(data.email).toLowerCase();
  const cell = phoneKey(data.cell);
  return sessions.find((s) => {
    if (!s || !["paid", "no_payment_required"].includes(s.payment_status)) return false;
    if (ref && (s.id === ref || s.customer === ref)) return true;
    const cd = s.customer_details || {};
    if (email && clean(cd.email).toLowerCase() === email) return true;
    if (cell && phoneKey(cd.phone) === cell) return true;
    return false;
  }) || null;
}

export const RESCUE_NOTE = "[Rescued from Netlify spam. Any uploaded files (and the EIN, if they typed one) are only in Netlify > Forms > Spam.]";
export function rescuedData(data) {
  const n = clean(data["other-notes"]);
  return { ...data, "other-notes": n ? n + " " + RESCUE_NOTE : RESCUE_NOTE };
}

export function alertNote(entry) {
  const d = entry.data || {};
  const plan = entry.form === "website-info" ? "website only" : clean(d.plan) || "?";
  return [
    "Welcome form may be stuck in Netlify spam",
    "",
    "Sent: " + new Date(entry.at).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " PT (" + plan + ")",
    "Business: " + (clean(d["business-name"]) || "?"),
    "Name: " + (clean(d["owner-name"]) || "?") + " | Email: " + (clean(d.email) || "?") + " | Cell: " + (clean(d.cell) || "?"),
    "",
    "It never arrived the normal way, and no Stripe payment matches it, so it wasn't added on its own.",
    "Check: Netlify > Forms > Spam. If it's a real client, tap Not spam (that adds them as usual).",
    "If it's junk, delete this contact.",
  ].join("\n");
}

// deps: { store, doneStore, sessions(), rescue(form, data), alert(entry), now }
export async function checkBackups(deps) {
  const now = deps.now || Date.now();
  const { blobs } = await deps.store.list();
  const out = [];
  let sessions = null;
  for (const { key } of blobs) {
    const e = await deps.store.get(key, { type: "json" });
    if (!e || !e.at) { await deps.store.delete(key); continue; }
    const at = Date.parse(e.at);
    if (now - at > KEEP_MS) { await deps.store.delete(key); out.push({ key, result: "expired" }); continue; }
    if (now - at < WAIT_MS) { out.push({ key, result: "waiting" }); continue; }
    const done = await findDone(deps.doneStore, doneKeys({ email: e.data.email, phones: [e.data.cell] }));
    if (done && Date.parse(done.last) >= at - 5 * 60 * 1000) { await deps.store.delete(key); out.push({ key, result: "arrived" }); continue; }
    if (!sessions) sessions = await deps.sessions();
    const paid = matchPayment(e.data, sessions);
    if (paid) { await deps.rescue(e.form, rescuedData(e.data)); out.push({ key, result: "rescued", session: paid.id }); }
    else { await deps.alert(e); out.push({ key, result: "alerted" }); }
    await deps.store.delete(key);
  }
  return out;
}
