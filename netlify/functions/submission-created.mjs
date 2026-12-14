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
  ["main-number", "Number customers call now"],
  ["iphone", "iPhone or Android"],
  ["alert-cell", "Cell for business calls + app"],
  ["different", "What makes them different"],
  ["has-domain", "Owns a web address"],
  ["domain", "Web address they own"],
  ["domain-ideas", "No web address yet: name ideas (owner buys it on the setup call)"],
  ["reviews", "Favorite reviews"],
  ["google-listing", "Google listing (request Manager access)"],
  ["google-email", "Email that runs their Google listing"],
  ["booking-hours", "Days and hours they take jobs"],
  ["job-length", "Typical job length"],
  ["ai-answer", "AI receptionist (Pro)"],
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
  const names = { starter: "plan-starter", growth: "plan-growth", pro: "plan-radiant", radiant: "plan-radiant" };
  if (names[base]) tags.push(names[base]);
  if (/-yearly$/.test(plan)) tags.push("billing-yearly");
  // Starter, Growth and Pro: Claude requests Manager access to their Google listing.
  if (names[base] && clean(data["google-listing"]) && !/^none$/i.test(clean(data["google-listing"]))) tags.push("google-access-todo");
  if (clean(data["has-domain"]) === "Yes") tags.push("domain-access-todo");
  return tags;
}

export function buildNote(data) {
  const lines = ["Setup form answers (welcome page)", ""];
  for (const [key, label] of FIELDS) {
    const v = clean(data[key]);
    if (v) lines.push(label + ": " + v);
  }
  return lines.concat(domainLines(data)).join("\n");
}

// Web address access (both welcome forms). Owner never types a password: they invite
// ardeonsystems@gmail.com at their domain company, or we do it with them on a call.
const WHERE_NAMES = { godaddy: "GoDaddy", squarespace: "Squarespace (or Google Domains)", wix: "Wix", namecheap: "Namecheap", porkbun: "Porkbun",
  cloudflare: "Cloudflare", ionos: "IONOS", networksolutions: "Network Solutions", bluehost: "Bluehost", hostinger: "Hostinger", shopify: "Shopify", other: "Somewhere else", notsure: "Not sure" };
export function domainLines(data) {
  if (clean(data["has-domain"]) !== "Yes" || !clean(data.domain)) return [];
  const where = clean(data["domain-where"]);
  const access = clean(data["domain-access"]);
  const out = ["", "WEB ADDRESS ACCESS", "Domain: " + clean(data.domain)];
  if (where) out.push("Kept at: " + (WHERE_NAMES[where] || where));
  if (access) out.push("Access: " + access);
  if (clean(data["domain-who"])) out.push("Set up by (contact them): " + clean(data["domain-who"]));
  if (clean(data["domain-lookup"])) out.push(clean(data["domain-lookup"]));
  if (/^Done/.test(access)) out.push("NEXT: accept the invite in ardeonsystems@gmail.com (GoDaddy invites run out in 2 to 3 days).");
  if (/email on it: (?!none)/.test(clean(data["domain-lookup"]))) out.push("EMAIL RUNS ON THIS DOMAIN: never change MX records.");
  return out;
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
const WEBSITE_FIELDS = [["owner-name", "Owner name"], ["cell", "Owner cell"], ["email", "Email"], ["business-name", "Business name"], ["site-phone", "Phone for website"], ["hours", "Hours"], ["address", "Business address"], ["show-address", "Address on site"], ["towns", "Area served"], ["services", "Services"], ["different", "What makes them different"], ["license", "License number"], ["google-listing", "Google listing"], ["facebook", "Facebook"], ["old-website", "Old website"], ["form-email", "Request-a-time emails go to"], ["pages", "Pages wanted"], ["has-domain", "Owns a web address"], ["domain-ideas", "No web address yet: name ideas (owner buys it, we help)"], ["reviews", "Favorite reviews"], ["other-notes", "Other notes"]];
const fileUrl = (v) => (v && typeof v === "object" ? v.url || "" : clean(v));
export function buildWebsiteNote(data) {
  const lines = ["Website only: client form answers (website-welcome page)", ""];
  for (const [key, label] of WEBSITE_FIELDS) { const v = Array.isArray(data[key]) ? data[key].join(", ") : clean(data[key]); if (v) lines.push(label + ": " + v); }
  const files = ["logo", "photo-1", "photo-2", "photo-3", "photo-4", "photo-5", "photo-6", "photo-7", "photo-8"].map((k) => [k, fileUrl(data[k])]).filter(([, u]) => u);
  if (files.length) lines.push("", "Files (also in Netlify > Forms > website-info): " + files.map(([k]) => k).join(", "));
  return lines.concat(domainLines(data)).join("\n");
}
async function websiteToGhl(data, token, locationId) {
  const name = clean(data["owner-name"]); const parts = name.split(/\s+/).filter(Boolean);
  const c = { locationId, name: name || undefined, firstName: parts[0] || undefined, lastName: parts.length > 1 ? parts.slice(1).join(" ") : undefined,
    email: clean(data.email) || undefined, phone: toE164(data.cell), companyName: clean(data["business-name"]) || undefined, address1: clean(data.address) || undefined, source: "Website-only welcome form" };
  Object.keys(c).forEach((k) => c[k] === undefined && delete c[k]);
  const up = await ghl("/contacts/upsert", token, c);
  const id = up.contact && up.contact.id;
  if (!id) return;
  await ghl("/contacts/" + id + "/tags", token, { tags: ["client", "website-form", "plan-website"].concat(clean(data["has-domain"]) === "Yes" ? ["domain-access-todo"] : []) });
  await ghl("/contacts/" + id + "/notes", token, { body: buildWebsiteNote(data) });
  console.log("GHL website client " + (up.new ? "created" : "updated") + ": " + id);
}

export default async (req) => {
  let payload;
  try {
    ({ payload } = await req.json());
  } catch {
    return new Response("bad event", { status: 400 });
  }
  const formName = payload && payload.form_name;
  if (formName !== "setup-info" && formName !== "mockup-request" && formName !== "website-info") return new Response("skipped");

  const token = process.env.GHL_TOKEN;
  if (!token) {
    console.log("GHL_TOKEN not set; skipping GHL copy");
    return new Response("no token");
  }
  const locationId = process.env.GHL_LOCATION_ID || DEFAULT_LOCATION;
  const data = payload.data || {};
  if (formName === "website-info") {
    try { await websiteToGhl(data, token, locationId); } catch (err) { console.log("GHL website copy failed: " + err.message); }
    return new Response("ok");
  }
  if (formName === "mockup-request") {
    if (clean(data["company-site"])) return new Response("bot");
    try { await mockupToGhl(data, token, locationId); } catch (err) { console.log("GHL mockup copy failed: " + err.message); }
    return new Response("ok");
  }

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
