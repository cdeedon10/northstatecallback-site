// Every 5 minutes: email the "account is ready, do your ID check" message
// to a client whose account is built and whose ID check is not done, once.
// Only clients added on/after OWNER_MAIL_START (default 2026-12-24), so older contacts never get it. Logic: ../lib/owner-mail.mjs. Off: OWNER_MAIL_OFF=yes.
import { openStore } from "../lib/welcome-done.mjs";
import { sendOwnerMail } from "../lib/owner-mail.mjs";
import { gmailSend } from "../lib/reminders-live.mjs";
import { startSecret, startLink, planFromTags, stepsFor, doneTag, okTag } from "../lib/start-page.mjs";

// Schedule turned off Dec 31 2026 (HighLevel closed).

const LOC = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";

export async function run(deps = {}) {
  const token = process.env.GHL_TOKEN, secret = startSecret();
  if (!token || !secret || !process.env.GMAIL_APP_PASSWORD) return [{ skip: "not set up" }];
  const r = await fetch("https://services.leadconnectorhq.com/contacts/search", { method: "POST", headers: { Authorization: "Bearer " + token, Version: "2021-07-28", "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ locationId: LOC(), pageLimit: 100, filters: [{ field: "tags", operator: "eq", value: "account-built" }] }) });
  if (!r.ok) throw new Error("HighLevel " + r.status);
  const store = deps.store || await openStore("owner-mail");
  const out = [];
  for (const ct of ((await r.json()).contacts || []).slice(0, 100)) {
    const tags = ct.tags || [];
    if (!tags.includes("client") || tags.includes("test-contact")) continue;
    const plan = planFromTags(tags);
    const steps = stepsFor(plan, tags, "");
    if (!steps.includes("idcheck") || tags.includes(doneTag("idcheck")) || tags.includes(okTag("idcheck"))) continue;
    const rec = (await store.get("m-" + ct.id, { type: "json" }).catch(() => null)) || {};
    if (rec.id && rec.id.ok) continue; // once each. A failed send is retried next hour.
    if (Date.parse(ct.dateAdded || 0) < Date.parse(process.env.OWNER_MAIL_START || "2026-12-24T00:00:00Z")) continue;
    const res = await sendOwnerMail("id", ct.id, { name: ct.firstName, business: ct.companyName, email: ct.email, link: startLink(secret, ct.id) + "&s=idcheck", tags }, { store, send: gmailSend, off: process.env.OWNER_MAIL_OFF === "yes", testTo: process.env.REMINDER_TEST_TO || "", ...deps });
    out.push({ id: ct.id, ...res });
  }
  return out;
}

export default async () => {
  try { const r = await run(); if (r.length) console.log("owner mail: " + JSON.stringify(r)); }
  catch (e) { console.log("owner mail failed: " + e.message); }
};
