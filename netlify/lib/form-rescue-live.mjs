// Real Stripe, Netlify Blobs and HighLevel for the spam rescue (logic in ./form-rescue.mjs).
// No new secrets: STRIPE_KEY (read Checkout Sessions) and GHL_TOKEN are already set.
import { checkBackups, alertNote } from "./form-rescue.mjs";
import { openStore, phoneKey } from "./welcome-done.mjs";
import { stripe } from "./reminders-live.mjs";
import { welcomeToGhl, saveClient } from "../functions/submission-created.mjs";

const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";
const clean = (v) => (v == null ? "" : String(v).trim());

// Paid checkouts from the last 60 days (up to 300).
export async function paidSessions() {
  if (!process.env.STRIPE_KEY) throw new Error("STRIPE_KEY not set");
  const since = Math.floor(Date.now() / 1000) - 60 * 24 * 3600;
  let out = [], after = "";
  for (let i = 0; i < 3; i++) {
    const r = await stripe("/v1/checkout/sessions?status=complete&limit=100&created[gte]=" + since + (after ? "&starting_after=" + after : ""));
    out = out.concat(r.data || []);
    if (!r.has_more || !r.data.length) break;
    after = r.data[r.data.length - 1].id;
  }
  return out;
}

// Not sure it's real: a contact tagged form-in-spam (the HighLevel workflow sends Chris an app alert).
async function alert(entry) {
  const token = process.env.GHL_TOKEN;
  if (!token) throw new Error("GHL_TOKEN not set");
  const d = entry.data || {};
  const name = clean(d["owner-name"]); const parts = name.split(/\s+/).filter(Boolean);
  const c = { locationId: LOCATION(), firstName: parts[0] || undefined, lastName: parts.length > 1 ? parts.slice(1).join(" ") : undefined,
    email: clean(d.email) || undefined, phone: phoneKey(d.cell) || undefined, companyName: clean(d["business-name"]) || undefined, source: "Welcome form (spam check)" };
  Object.keys(c).forEach((k) => c[k] === undefined && delete c[k]);
  await saveClient(token, LOCATION(), c, ["form-in-spam"], alertNote(entry));
}

export async function runRescue() {
  return checkBackups({
    store: await openStore("form-backup"),
    doneStore: await openStore("welcome-done"),
    sessions: paidSessions,
    rescue: (form, data) => welcomeToGhl(form, data),
    alert,
  });
}
