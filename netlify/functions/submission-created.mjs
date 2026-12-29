// Runs on Netlify each time a form is sent (Netlify's built-in "submission-created" event).
// For the welcome-page setup form ("setup-info") it adds or updates the client as a
// contact in GoHighLevel, then adds a note with all their answers.
// The GHL token lives ONLY in Netlify's environment variables (GHL_TOKEN). Never put it in this repo.

import { doneKeys, markDone, openStore } from "../lib/welcome-done.mjs";
import { startSecret, checkKey, doneTag, startLink } from "../lib/start-page.mjs";

const API = "https://services.leadconnectorhq.com";
// Ardeon Systems sub-account. Can be changed with the GHL_LOCATION_ID env var.
const DEFAULT_LOCATION = "jj9haAB2A5ORnpbfcrlv";

// [form field, label in the note]
const FIELDS = [
  ["plan", "Plan"],
  ["owner-name", "Owner name"],
  ["cell", "Owner cell"],
  ["email", "Login email"],
  ["call-number", "Best number for setup call"], // old form (before Dec 16 trim); now the cell
  ["business-name", "Business name"],
  ["legal-name", "Legal business name"],
  ["ein", "EIN"],
  ["no-ein", "No EIN"],
  ["address", "Business address"],
  ["show-address", "Address on Google + website"],
  ["website", "Website"],
  ["hours", "Hours"],
  ["towns", "Towns served"],
  ["services", "Services"],
  ["job-tracking", "How they track jobs"],
  ["facebook", "Facebook"],
  ["main-number", "Number customers call now"],
  ["iphone", "Cell phone type (iPhone / Android / flip phone)"],
  ["ring-on", "New number rings"],
  ["alert-cell", "Number to ring (External Phone Number)"],
  ["other-alerts", "Others who get alerts (make each a GHL user + app)"],
  ["different", "What makes them different"],
  ["has-domain", "Owns a web address"],
  ["domain", "Web address they own"],
  ["domain-ideas", "No web address yet: name ideas (owner buys it on the setup call)"],
  ["reviews", "Favorite reviews"],
  ["google-listing", "Google listing (request Manager access)"],
  ["review-link", "Google review link"],
  ["hours-default", "Hours not clear: we used Mon-Fri 8 AM-5 PM for the calendar (owner was told, can change)"],
  ["google-email", "Email that runs their Google listing"],
  ["booking-hours", "Days and hours they take jobs"],
  ["job-length", "Typical job length"],
  ["ai-answer", "AI receptionist (Pro)"],
  ["ai-prices", "AI: what to say about prices (Pro)"],
  ["ai-no-jobs", "AI: jobs they don't take (Pro)"],
  ["ai-emergency", "AI: what counts as an emergency (Pro)"],
  ["review-name", "Sign review replies as (Pro)"],
  ["photo-rights", "Photo/logo rights"],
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
  // Yearly links send "starter-yearly" / "growth-yearly". Pro's code key is "pro".
  const base = plan.replace(/-yearly$/, "");
  const names = { starter: "plan-starter", growth: "plan-growth", pro: "plan-pro", radiant: "plan-pro" };
  if (names[base]) tags.push(names[base]);
  if (/-yearly$/.test(plan)) tags.push("billing-yearly");
  // Starter, Growth and Pro: Claude requests Manager access to their Google listing.
  if (names[base] && clean(data["google-listing"]) && !/^none$/i.test(clean(data["google-listing"]))) tags.push("google-access-todo");
  if (clean(data["has-domain"]) === "Yes") tags.push("domain-access-todo");
  // New number rings an office landline (not a cell): set it up + test it on the setup call.
  if (/landline/i.test(clean(data["ring-on"]))) tags.push("rings-landline");
  // Flip phone (no app): start page skips the app step; alerts go another way (see no-app-owner notes).
  if (/flip/i.test(clean(data.iphone))) tags.push("no-app");
  // Pro: job photos already sent on this form, so the start page doesn't ask for them again.
  if (base === "pro" && FILE_KEYS.some((k) => k.startsWith("photo-") && fileUrl(data[k]))) tags.push(doneTag("photos"));
  return tags;
}

const FILE_KEYS = ["ein-letter", "logo", "photo-1", "photo-2", "photo-3", "photo-4", "photo-5", "photo-6", "photo-7", "photo-8"];
// Netlify sends an uploaded file as {url, filename, ...}. The url only works for a short time,
// so the note just lists which files came in; the files stay in Netlify > Forms.
const fileUrl = (v) => (v && typeof v === "object" ? v.url || "" : clean(v));
const fileLine = (data, formName) => {
  const got = FILE_KEYS.filter((k) => fileUrl(data[k]));
  return got.length ? ["", "Files (in Netlify > Forms > " + formName + "): " + got.join(", ")] : [];
};

// The Stripe checkout (cs_...) or customer (cus_...) the client paid with, taken from their welcome link. The build thread checks
// THIS in Stripe, so a client who paid with one email and typed another on the form is still found. Private (GHL note only).
export const paidRefLine = (data) => /^(cs_(live|test)_|cus_)[A-Za-z0-9]+$/.test(clean(data["paid-ref"])) ? ["Paid with Stripe (check this one): " + clean(data["paid-ref"])] : [];

export function buildNote(data) {
  const lines = ["Setup form answers (welcome page)", ""].concat(paidRefLine(data), paidRefLine(data).length ? [""] : []);
  for (const [key, label] of FIELDS) {
    const v = clean(data[key]);
    if (v) lines.push(label + ": " + v);
  }
  return lines.concat(fileLine(data, "setup-info"), domainLines(data)).join("\n");
}

// Web address (both welcome forms). Changed Dec 24 2026: no invites. The owner only says where it's kept and that
// they can sign in. We connect it LAST (after they approve the site, because it replaces the old site right away):
// GoDaddy/Cloudflare = HighLevel Sites > Domains > Connect a domain > Authorize, owner signs in; others = two records by hand.
const WHERE_NAMES = { godaddy: "GoDaddy", squarespace: "Squarespace (or Google Domains)", wix: "Wix", namecheap: "Namecheap", porkbun: "Porkbun",
  cloudflare: "Cloudflare", ionos: "IONOS", networksolutions: "Network Solutions", bluehost: "Bluehost", hostinger: "Hostinger", shopify: "Shopify", hostgator: "HostGator", dynadot: "Dynadot", namecom: "Name.com", other: "Somewhere else", notsure: "Not sure" };
export function domainLines(data) {
  if (clean(data["has-domain"]) !== "Yes" || !clean(data.domain)) return [];
  const where = clean(data["domain-where"]);
  const access = clean(data["domain-access"]);
  const out = ["", "WEB ADDRESS ACCESS", "Domain: " + clean(data.domain)];
  if (where) out.push("Kept at: " + (WHERE_NAMES[where] || where));
  if (access) out.push("Access: " + access);
  if (clean(data["domain-who"])) out.push("Set up by (contact them): " + clean(data["domain-who"]));
  if (where === "godaddy") out.push("GoDaddy sign-in email: " + (clean(data["domain-godaddy-email"]) || clean(data.email) || "(ask them)"));
  if (clean(data["domain-lookup"])) out.push(clean(data["domain-lookup"]));
  if (where === "godaddy") out.push("NEXT (step A8, automatic, nobody texts anyone; details /mnt/project-files/onboarding/Domain-Access-Request.md): send GoDaddy's access request (our GoDaddy account > Delegate Access > + Request Access: the owner's name, the GoDaddy email above, Domains Only/Management). They get an email called (Ardeon Systems is requesting account access) and tap Sign In to Give Access, sign in, approve. Requests run out in 48 to 72 hours. Then add tag domain-request-sent. We hear of the approval by GoDaddy's confirmation email to ardeonsystems@gmail.com: then add start-domain-ok. If it runs out, add domain-request-expired.");
  else out.push("NEXT: on the setup call the owner adds ardeonsystems@gmail.com as a helper (see the call sheet on the staff page). Connect the address LAST, after they approve the site (it replaces their old site at once).");
  if (/^Not sure/.test(access)) out.push("They are not sure of their login: help them reset it before the connect call.");
  if (/email on it: (?!none)/.test(clean(data["domain-lookup"]))) out.push("EMAIL RUNS ON THIS DOMAIN: never change MX records or nameservers.");
  return out;
}

async function ghl(path, token, body, method = "POST") {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      Version: "2021-07-28",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(method + " " + path.split("?")[0] + " failed: " + res.status + " " + text.slice(0, 300));
  return text ? JSON.parse(text) : {};
}

// ---------- sent twice? no duplicates (Chris, Dec 14) ----------
// A client may send the welcome form again (new phone, other computer, fixed an answer).
// Then we find the SAME contact (by email, then by cell) and REPLACE the old answers note,
// so GHL never gets a second contact or a second copy of the answers.
async function findContact(token, locationId, email, phones) {
  const tries = [];
  if (email) tries.push("email=" + encodeURIComponent(email));
  for (const p of phones) if (p) tries.push("number=" + encodeURIComponent(p));
  for (const q of tries) {
    try {
      const r = await ghl("/contacts/search/duplicate?locationId=" + locationId + "&" + q, token, undefined, "GET");
      if (r && r.contact && r.contact.id) return r.contact;
    } catch (e) { console.log("lookup failed: " + e.message); }
  }
  return null;
}

// What to change on a contact we already have. The email they just typed is their login
// email, so it replaces an older one (saveClient retries without it if GHL refuses, e.g.
// another contact has it). A different phone is only kept in the note.
export function updateFields(contact, existing) {
  const out = { ...contact };
  delete out.locationId;
  if (existing.phone && out.phone && existing.phone !== out.phone) delete out.phone;
  if (existing.source) delete out.source;
  return out;
}

const ptTime = (d = new Date()) => d.toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " PT";

// First line of the note says which form it is. A second send replaces that note.
export function updatedNote(body, when) {
  const lines = body.split("\n");
  lines.splice(1, 0, "UPDATED " + when + ": they sent the form again. These are their newest answers (the old copy was replaced).");
  return lines.join("\n");
}

async function saveNote(token, id, body) {
  const head = body.split("\n")[0];
  let old = null;
  try {
    const r = await ghl("/contacts/" + id + "/notes", token, undefined, "GET");
    old = (r.notes || []).find((n) => typeof n.body === "string" && n.body.split("\n")[0] === head) || null;
  } catch (e) { console.log("notes list failed: " + e.message); }
  if (old) {
    await ghl("/contacts/" + id + "/notes/" + old.id, token, { body: updatedNote(body, ptTime()) }, "PUT");
    return "replaced";
  }
  await ghl("/contacts/" + id + "/notes", token, { body });
  return "added";
}

// Sent again? Don't bring back "-todo" tags we already cleared after doing the work.
// (The replaced note is marked UPDATED, so a new answer still gets seen.)
export function resendTags(tags, found) {
  const had = (found && found.tags) || [];
  if (!had.includes("welcome-form") && !had.includes("website-form")) return tags;
  return tags.filter((t) => !/-todo$/.test(t) || had.includes(t));
}

// Create or update ONE contact, add tags, add or replace the answers note.
export async function saveClient(token, locationId, contact, tags, note) {
  const phones = [contact.phone];
  const found = await findContact(token, locationId, contact.email, phones);
  let id, how;
  if (found) {
    id = found.id; how = "updated";
    const fields = updateFields(contact, found);
    try {
      await ghl("/contacts/" + id, token, fields, "PUT");
    } catch (e) {
      if (!fields.email) throw e;
      console.log("update with new email failed, keeping the old email: " + e.message);
      delete fields.email;
      await ghl("/contacts/" + id, token, fields, "PUT");
    }
  } else {
    const up = await ghl("/contacts/upsert", token, contact);
    id = up.contact && up.contact.id; how = up.new ? "created" : "updated";
  }
  if (!id) return null;
  await ghl("/contacts/" + id + "/tags", token, { tags: resendTags(tags, found) });
  const n = await saveNote(token, id, note);
  console.log("GHL contact " + how + " (note " + n + "): " + id);
  return id;
}

// Marks this client as "form sent" so reminder emails stop. The welcome link can carry
// the Stripe checkout (session_id=cs_...) or customer (c=cus_...), so we know who paid
// even if they type a different email on the form.
async function resolveCustomer(ref) {
  ref = clean(ref);
  if (/^cus_[A-Za-z0-9]+$/.test(ref)) return ref;
  if (/^cs_(live|test)_[A-Za-z0-9]+$/.test(ref) && process.env.STRIPE_KEY) {
    try {
      const r = await fetch("https://api.stripe.com/v1/checkout/sessions/" + ref, { headers: { Authorization: "Bearer " + process.env.STRIPE_KEY } });
      const j = await r.json();
      if (r.ok && typeof j.customer === "string") return j.customer;
    } catch (e) { console.log("stripe lookup failed: " + e.message); }
  }
  return "";
}
async function rememberSent(data, form) {
  try {
    const cus = await resolveCustomer(data["paid-ref"]);
    const keys = doneKeys({ cus, email: data.email, phones: [data.cell] });
    if (!keys.length) return;
    const store = await openStore("welcome-done");
    await markDone(store, keys, { form, at: new Date().toISOString() });
  } catch (e) { console.log("could not mark form sent: " + e.message); }
}

// ---------- free mockup form ("mockup-request", on every page) ----------
const MOCKUP_FIELDS = [["name", "Name"], ["business", "Business"], ["town", "Town"], ["trade", "What they do"], ["phone", "Cell"], ["email", "Email"], ["website", "Website"], ["need", "Needs"], ["notes", "Notes"]];
export function buildMockupContact(data, locationId) {
  const name = clean(data.name); const parts = name.split(/\s+/).filter(Boolean);
  const site = clean(data.website);
  const c = {
    locationId, name: name || undefined, firstName: parts[0] || undefined, lastName: parts.length > 1 ? parts.slice(1).join(" ") : undefined,
    email: clean(data.email) || undefined, phone: toE164(data.phone), companyName: clean(data.business) || undefined,
    city: clean(data.town) || undefined, website: site || undefined, source: "Website mockup form",
  };
  Object.keys(c).forEach((k) => c[k] === undefined && delete c[k]);
  return c;
}
export function buildMockupNote(data) {
  const lines = ["Free mockup request (website form)", ""];
  for (const [key, label] of MOCKUP_FIELDS) { const v = Array.isArray(data[key]) ? data[key].join(", ") : clean(data[key]); if (v) lines.push(label + ": " + v); }
  return lines.join("\n");
}
async function mockupToGhl(data, token, locationId) {
  const contact = buildMockupContact(data, locationId);
  if (!contact.email && !contact.phone) { console.log("mockup form: no phone or email, skipped GHL"); return; }
  const up = await ghl("/contacts/upsert", token, contact);
  const id = up.contact && up.contact.id;
  if (!id) return;
  await ghl("/contacts/" + id + "/tags", token, { tags: ["lead", "mockup-request"] });
  await ghl("/contacts/" + id + "/notes", token, { body: buildMockupNote(data) });
  const due = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  try { await ghl("/contacts/" + id + "/tasks", token, { title: "Make free mockup: " + (clean(data.business) || clean(data.name)), body: buildMockupNote(data), dueDate: due, completed: false }); }
  catch (e) { console.log("mockup task failed: " + e.message); }
  console.log("GHL mockup lead " + (up.new ? "created" : "updated") + ": " + id);
}

// ---------- website-only client form ("website-info", website-welcome.html) ----------
const WEBSITE_FIELDS = [["owner-name", "Owner name"], ["cell", "Owner cell"], ["email", "Email"], ["business-name", "Business name"], ["site-phone", "Phone for website"], ["hours", "Hours"], ["address", "Business address"], ["show-address", "Address on site"], ["towns", "Area served"], ["services", "Services"], ["different", "What makes them different"], ["license", "License number"], ["google-listing", "Google listing"], ["facebook", "Facebook"], ["old-website", "Old website"], ["form-email", "Request-a-time emails go to"], ["pages", "Pages wanted"], ["photo-rights", "Photo/logo rights"], ["has-domain", "Owns a web address"], ["domain-ideas", "No web address yet: name ideas (owner buys it, we help)"], ["reviews", "Favorite reviews"], ["other-notes", "Other notes"]];
export function buildWebsiteNote(data) {
  const lines = ["Website only: client form answers (website-welcome page)", ""];
  for (const [key, label] of WEBSITE_FIELDS) { const v = Array.isArray(data[key]) ? data[key].join(", ") : clean(data[key]); if (v) lines.push(label + ": " + v); }
  return lines.concat(fileLine(data, "website-info"), domainLines(data)).join("\n");
}
async function websiteToGhl(data, token, locationId) {
  const name = clean(data["owner-name"]); const parts = name.split(/\s+/).filter(Boolean);
  const c = { locationId, name: name || undefined, firstName: parts[0] || undefined, lastName: parts.length > 1 ? parts.slice(1).join(" ") : undefined,
    email: clean(data.email) || undefined, phone: toE164(data.cell), companyName: clean(data["business-name"]) || undefined, address1: clean(data.address) || undefined, source: "Website-only welcome form" };
  Object.keys(c).forEach((k) => c[k] === undefined && delete c[k]);
  return saveClient(token, locationId, c, ["client", "website-form", "plan-website"].concat(clean(data["has-domain"]) === "Yes" ? ["domain-access-todo"] : []), buildWebsiteNote(data));
}

// ---------- owner "start here" page (start.html): files + change requests ----------
// The owner's private start-page link, saved as its own note (same first line every time, so a
// second welcome form replaces it). The Hub reads it from here.
export const startNote = (link) => ["Start page link (send to the owner)", "", link].join("\n");
// Both forms carry the page's signed link (c, l, k), so only a real client's page can write to GHL.
const START_FILES = ["file-1", "file-2", "file-3", "file-4", "file-5"];
export function startFormNote(formName, data, when) {
  const what = clean(data.kind) === "photos" ? "Job photos" : "Customer list";
  if (formName === "change-request") {
    return ["Change request (start page)", "", "Sent: " + when, "", clean(data.request)].join("\n");
  }
  const got = START_FILES.filter((k) => fileUrl(data[k]));
  const lines = [what + " from the owner (start page)", "", "Sent: " + when];
  if (got.length) lines.push("Files (in Netlify > Forms > owner-files): " + got.length);
  if (clean(data.note)) lines.push("Owner's note: " + clean(data.note));
  return lines.join("\n");
}
export function startFormTags(formName, data) {
  // -todo: the Hub picks it up. -new: starts the GHL workflow "Change request alert" (inbox note on
  // their conversation + HighLevel app alert to Chris; never a text), which then removes -new.
  if (formName === "change-request") return ["change-request-todo", "change-request-new"];
  return clean(data.kind) === "photos" ? [doneTag("photos"), "photos-todo"] : [doneTag("list"), "customer-list-todo"];
}
async function startFormToGhl(formName, data, token, locationId) {
  if (!checkKey(startSecret(), data.c, data.k)) { console.log(formName + ": bad or missing link key, skipped GHL"); return; }
  if (formName === "change-request" && !clean(data.request)) return;
  const c = clean(data.c);
  const got = await ghl("/contacts/" + c, token, undefined, "GET");
  const contact = got.contact || got;
  if (!contact || contact.locationId !== locationId) { console.log(formName + ": contact not in our account, skipped"); return; }
  await ghl("/contacts/" + c + "/notes", token, { body: startFormNote(formName, data, ptTime()) });
  if (formName === "change-request") {
    // The workflow shows this field in the inbox note and the app alert. GHL field "Change request" (contact.change_request).
    const field = process.env.GHL_CHANGE_FIELD_ID || "wW4aIqkK4oOXzbob1JdY";
    await ghl("/contacts/" + c, token, { customFields: [{ id: field, field_value: clean(data.request).slice(0, 2000) }] }, "PUT");
  }
  await ghl("/contacts/" + c + "/tags", token, { tags: startFormTags(formName, data) });
  console.log(formName + " saved on GHL contact " + c);
  // Job photos sent from the setup page are a "done" tap too: wake the check at once (build-fire.mjs; the scheduled check stays the backup).
  if (formName === "owner-files" && clean(data.kind) === "photos") {
    try { const { fireStepLive } = await import("../lib/build-fire.mjs"); console.log("step fire (photos): " + await fireStepLive(c, "photos", contact)); }
    catch (e) { console.log("step fire (photos) failed: " + String((e && e.message) || e).slice(0, 80)); }
  }
}

export default async (req) => {
  let payload;
  try {
    ({ payload } = await req.json());
  } catch {
    return new Response("bad event", { status: 400 });
  }
  const formName = payload && payload.form_name;
  if (!["setup-info", "mockup-request", "website-info", "owner-files", "change-request"].includes(formName)) return new Response("skipped");

  const data = payload.data || {};
  if (formName === "setup-info" || formName === "website-info") { await welcomeToGhl(formName, data); return new Response("ok"); }

  const token = process.env.GHL_TOKEN;
  if (!token) {
    console.log("GHL_TOKEN not set; skipping GHL copy");
    return new Response("no token");
  }
  const locationId = process.env.GHL_LOCATION_ID || DEFAULT_LOCATION;
  if (formName === "owner-files" || formName === "change-request") {
    if (clean(data["bot-field"])) return new Response("bot");
    try { await startFormToGhl(formName, data, token, locationId); } catch (err) { console.log("GHL " + formName + " copy failed: " + err.message); }
    return new Response("ok");
  }
  if (clean(data["company-site"])) return new Response("bot");
  try { await mockupToGhl(data, token, locationId); } catch (err) { console.log("GHL mockup copy failed: " + err.message); }
  return new Response("ok");
};

// Both welcome forms: the normal path (Netlify's form event), the spam rescue (../lib/form-rescue.mjs)
// and the instant start-page link (start-link.mjs) all run this. Returns the GHL contact id ("" if none).
export async function welcomeToGhl(formName, data) {
  // Reminder emails stop as soon as either welcome form is sent (even if GHL is down).
  await rememberSent(data, formName);
  const token = process.env.GHL_TOKEN;
  if (!token) {
    console.log("GHL_TOKEN not set; skipping GHL copy");
    return "";
  }
  const locationId = process.env.GHL_LOCATION_ID || DEFAULT_LOCATION;
  try {
    const id = formName === "website-info"
      ? await websiteToGhl(data, token, locationId)
      : await saveClient(token, locationId, buildContact(data, locationId), buildTags(data), buildNote(data));
    // The owner's private start page link, as a note (the Hub and the "account built" email use it).
    if (id) {
      const link = startLink(startSecret(), id);
      await saveNote(token, id, startNote(link));
      // Email them the link too, once, in case they close the page (../lib/start-email.mjs).
      if (process.env.GMAIL_APP_PASSWORD) {
        try {
          const { sendStartEmailOnce } = await import("../lib/start-email.mjs");
          const { gmailSend } = await import("../lib/reminders-live.mjs");
          const { stepsFor, planFromTags } = await import("../lib/start-page.mjs");
          const tags = formName === "website-info" ? ["website-form", "plan-website"] : buildTags(data);
          console.log("start email: " + await sendStartEmailOnce(id, data, link, { store: await openStore("start-email"), send: gmailSend, off: process.env.START_EMAIL_OFF === "yes", testTo: process.env.REMINDER_TEST_TO || "" }, stepsFor(planFromTags(tags), tags)));
        } catch (e) { console.log("start email failed: " + e.message); }
      }
    }
    // Start the account build right away (not at the next hourly check). Never blocks or fails the form.
    if (id && formName !== "website-info") {
      try { const { fireBuildLive } = await import("../lib/build-fire.mjs"); console.log("build fire: " + await fireBuildLive(id, data)); }
      catch (e) { console.log("build fire failed: " + e.message); }
    }
    return id || "";
  } catch (err) {
    // The form itself still saved and emailed Chris. This only logs the GHL problem.
    console.log("GHL copy failed (" + formName + "): " + err.message);
    return "";
  }
}

// Finds the client's contact the welcome form made (by email, then cell). Used by start-link.mjs.
export async function findWelcomeContact(data) {
  const token = process.env.GHL_TOKEN;
  if (!token) return null;
  const locationId = process.env.GHL_LOCATION_ID || DEFAULT_LOCATION;
  const found = await findContact(token, locationId, clean(data.email), [toE164(data.cell)]);
  if (!found) return null;
  let tags = found.tags;
  if (!Array.isArray(tags)) { try { const r = await ghl("/contacts/" + found.id, token, undefined, "GET"); tags = (r.contact || r).tags || []; } catch (e) { tags = []; } }
  return tags.includes("welcome-form") || tags.includes("website-form") ? found : null;
}
