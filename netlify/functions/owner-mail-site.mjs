// Every 2 minutes: email the owner "your new website is ready to look at" once per version (store owner-mail, key "m-<contactId>", field "site:<note id>").
// Version = the newest contact note that starts "Site preview link:" (the build thread adds one per version, plus tag site-preview-ready).
// Growth, Pro, Website only. Never to tests. Off: OWNER_MAIL_OFF=yes. Logic: ../lib/owner-mail.mjs, ../lib/start-page.mjs.
import { openStore } from "../lib/welcome-done.mjs";
import { sendOwnerMail } from "../lib/owner-mail.mjs";
import { gmailSend } from "../lib/reminders-live.mjs";
import { startSecret, startLink, planFromTags, SITE_PLANS, sitePreviewFromNotes } from "../lib/start-page.mjs";

// Schedule turned off Dec 31 2026 (HighLevel closed).

const LOC = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";
const H = () => ({ Authorization: "Bearer " + process.env.GHL_TOKEN, Version: "2021-07-28", "Content-Type": "application/json", Accept: "application/json" });

export async function run(deps = {}) {
  const secret = startSecret();
  if (!process.env.GHL_TOKEN || !secret || !process.env.GMAIL_APP_PASSWORD) return [{ skip: "not set up" }];
  const f = deps.fetch || fetch;
  const r = await f("https://services.leadconnectorhq.com/contacts/search", { method: "POST", headers: H(),
    body: JSON.stringify({ locationId: LOC(), pageLimit: 100, filters: [{ field: "tags", operator: "eq", value: "site-preview-ready" }] }) });
  if (!r.ok) throw new Error("HighLevel " + r.status);
  const store = deps.store || await openStore("owner-mail");
  const out = [];
  for (const ct of ((await r.json()).contacts || []).slice(0, 100)) {
    const tags = ct.tags || [];
    if (!tags.includes("client") || tags.includes("test-contact") || tags.includes("site-approved") || tags.includes("site-change-requested")) continue;
    if (!SITE_PLANS.includes(planFromTags(tags))) continue;
    const nr = await f("https://services.leadconnectorhq.com/contacts/" + ct.id + "/notes", { headers: H() });
    if (!nr.ok) { out.push({ id: ct.id, skip: "notes " + nr.status }); continue; }
    const pv = sitePreviewFromNotes((await nr.json()).notes || []);
    if (!pv.id) { out.push({ id: ct.id, skip: "no valid preview note" }); continue; }
    const again = tags.some((t) => /^site-round-\d+$/.test(t));
    const res = await sendOwnerMail("site", ct.id, { name: ct.firstName, business: ct.companyName, email: ct.email, link: startLink(secret, ct.id) + "&s=site", tags, version: pv.id, again }, { store, send: gmailSend, off: process.env.OWNER_MAIL_OFF === "yes", testTo: process.env.REMINDER_TEST_TO || "", ...deps });
    out.push({ id: ct.id, ...res });
  }
  return out;
}

export default async () => {
  try { const r = await run(); if (r.length) console.log("site mail: " + JSON.stringify(r)); }
  catch (e) { console.log("site mail failed: " + e.message); }
};
