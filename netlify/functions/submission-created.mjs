// Runs on Netlify each time a form is sent (Netlify's built-in "submission-created" event).
// For the welcome-page setup form ("setup-info") it adds or updates the client as a
// contact in GoHighLevel, then adds a note with all their answers.
// The GHL token lives ONLY in Netlify's environment variables (GHL_TOKEN). Never put it in this repo.

const API = "https://services.leadconnectorhq.com";
// Ardeon Systems sub-account. Can be changed with the GHL_LOCATION_ID env var.
const DEFAULT_LOCATION = "jj9haAB2A5ORnpbfcrlv";

// [form field, label in the note]
const FIELDS = [
  ["plan", "Plan"],
  ["owner-name", "Owner name"],
  ["cell", "Owner cell"],
  ["email", "Login email"],
  ["call-number", "Best number for setup call"],
  ["business-name", "Business name"],
  ["legal-name", "Legal business name"],
  ["ein", "EIN"],
  ["no-ein", "No EIN"],
  ["address", "Business address"],
  ["website", "Website"],
  ["hours", "Hours"],
  ["towns", "Towns served"],
  ["services", "Services"],
  ["job-tracking", "How they track jobs"],
  ["facebook", "Facebook"],
  ["main-number", "Main shop number"],
  ["phone-company", "Phone company"],
  ["phone-company-other", "Phone company (other)"],
  ["phone-type", "Phone type"],
  ["iphone", "iPhone or Android"],
  ["phones", "Other phone lines"],
  ["alert-cell", "Cell for the app"],
  ["different", "What makes them different"],
  ["domain", "Web address they own"],
  ["reviews", "Favorite reviews"],
  ["booking-mode", "Booking: book a time or send a request"],
  ["booking-hours", "Booking: days and hours"],
  ["job-length", "Booking: typical job length"],
  ["other-notes", "Other notes"],
];

const clean = (v) => (v == null ? "" : String(v).trim());

// US numbers to +1XXXXXXXXXX. Anything else is passed through as typed.
export function toE164(raw) {
  const d = clean(raw).replace(/\D/g, "");
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d[0] === "1") return "+" + d;
  return clean(raw) || undefined;
}

export function buildContact(data, locationId) {
  const name = clean(data["owner-name"]);
  const parts = name.split(/\s+/).filter(Boolean);
  const site = clean(data.website);
  const c = {
    locationId,
    name: name || undefined,
    firstName: parts[0] || undefined,
    lastName: parts.length > 1 ? parts.slice(1).join(" ") : undefined,
    email: clean(data.email) || undefined,
    phone: toE164(data.cell),
    companyName: clean(data["business-name"]) || undefined,
    address1: clean(data.address) || undefined,
    website: site && !/^(none|no|n\/a)$/i.test(site) ? site : undefined,
    source: "Welcome form",
  };
  Object.keys(c).forEach((k) => c[k] === undefined && delete c[k]);
  return c;
}

// Tags are added in a separate call, so a contact's existing tags are kept
// (sending tags in the upsert would replace them all).
export function buildTags(data) {
  const plan = clean(data.plan).toLowerCase();
  const tags = ["client", "welcome-form"];
  // Yearly links send "starter-yearly" / "growth-yearly". Radiant's code key is "pro".
  const base = plan.replace(/-yearly$/, "");
  const names = { starter: "plan-starter", growth: "plan-growth", pro: "plan-radiant", radiant: "plan-radiant" };
  if (names[base]) tags.push(names[base]);
  if (/-yearly$/.test(plan)) tags.push("billing-yearly");
  return tags;
}

export function buildNote(data) {
  const lines = ["Setup form answers (welcome page)", ""];
  for (const [key, label] of FIELDS) {
    const v = clean(data[key]);
    if (v) lines.push(label + ": " + v);
  }
  return lines.join("\n");
}

async function ghl(path, token, body) {
  const res = await fetch(API + path, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      Version: "2021-07-28",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(path + " failed: " + res.status + " " + text.slice(0, 300));
  return text ? JSON.parse(text) : {};
}

export default async (req) => {
  let payload;
  try {
    ({ payload } = await req.json());
  } catch {
    return new Response("bad event", { status: 400 });
  }
  if (!payload || payload.form_name !== "setup-info") return new Response("skipped");

  const token = process.env.GHL_TOKEN;
  if (!token) {
    console.log("GHL_TOKEN not set; skipping GHL copy");
    return new Response("no token");
  }
  const locationId = process.env.GHL_LOCATION_ID || DEFAULT_LOCATION;
  const data = payload.data || {};

  try {
    const up = await ghl("/contacts/upsert", token, buildContact(data, locationId));
    const id = up.contact && up.contact.id;
    if (id) {
      await ghl("/contacts/" + id + "/tags", token, { tags: buildTags(data) });
      await ghl("/contacts/" + id + "/notes", token, { body: buildNote(data) });
    }
    console.log("GHL contact " + (up.new ? "created" : "updated") + ": " + id);
  } catch (err) {
    // The form itself still saved and emailed Chris. This only logs the GHL problem.
    console.log("GHL copy failed: " + err.message);
  }
  return new Response("ok");
};
