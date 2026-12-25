// Owner "start here" page (start.html): one private link per client with one-tap steps
// they can do before the setup call. Each step the owner ticks becomes a GHL tag on
// their contact in the Ardeon Systems sub-account ("start-app", "start-google", ...),
// so the Hub and Claude's hourly check can see it without asking anyone.
//
// The link is  https://ardeonsystems.com/start.html?c=<GHL contact id>&l=<their own sub-account id>&k=<key>
// k = a short signature of c made with the Netlify secret START_SECRET, so nobody can guess
// another client's link. l is optional and not signed: it only builds the Pro "connect Stripe"
// button (a link to their own GHL page, which still needs their login), so the link can be made
// the moment the welcome form comes in and l added later, once their account is built.

import { createHmac, timingSafeEqual } from "node:crypto";

const clean = (v) => (v == null ? "" : String(v).trim());
// Signing key: START_SECRET if set, else the GHL token Netlify already has (so nothing new to set up).
// If that key ever changes, old start links stop working: the Hub's link must be made again.
export const startSecret = () => process.env.START_SECRET || process.env.GHL_TOKEN || "";
const ID = /^[A-Za-z0-9]{6,40}$/;

export function signKey(secret, c) {
  return createHmac("sha256", secret).update("start|" + clean(c)).digest("base64url").slice(0, 22);
}

export const okLoc = (l) => !clean(l) || ID.test(clean(l));

export function checkKey(secret, c, k) {
  c = clean(c); k = clean(k);
  if (!secret || !ID.test(c) || k.length !== 22) return false;
  const want = Buffer.from(signKey(secret, c));
  const got = Buffer.from(k);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function startLink(secret, c, l = "") {
  const q = new URLSearchParams({ c: clean(c) });
  if (clean(l)) q.set("l", clean(l));
  q.set("k", signKey(secret, c));
  return "https://ardeonsystems.com/start.html?" + q.toString();
}

// Which plan a client is on, from the tags the welcome form put on their contact.
export function planFromTags(tags = []) {
  if (tags.includes("plan-radiant") || tags.includes("plan-pro")) return "pro";
  if (tags.includes("plan-growth")) return "growth";
  if (tags.includes("plan-starter")) return "starter";
  if (tags.includes("plan-website")) return "website";
  return "";
}

// Every step the page can show. "when" says which clients see it.
export const STEPS = [
  // Google: only when the welcome form gave a Google listing (submission-created tags "google-access-todo";
  // "I'm not on Google" / "none" gets no tag, Dec 18 rehearsal). Any start-google tick keeps it showing.
  { id: "google", when: (p, t) => p !== "website" && p !== "" && (t.includes("google-access-todo") || t.includes("start-google") || t.includes("start-google-ok")) },
  { id: "domain", when: (p, t) => t.includes("domain-access-todo") || t.includes("start-domain") || t.includes("start-domain-ok") },
  // Flip phone on the welcome form (tag "no-app"): no app to install, so no app step.
  { id: "app", when: (p, t) => p !== "website" && !t.includes("no-app") },
  // ID check (Dec 18): the phone company's one-time selfie + photo ID check for their account. Owner does it alone,
  // logged in, before we buy their number. Covers texting approval's ID check too. Claude turns on the owner's
  // Settings access for it and back off once the page shows "Verified" (hourly check adds "start-idcheck-ok").
  { id: "idcheck", when: (p) => p !== "website" },
  { id: "line", when: () => true },
  // Customer list: done on the setup call (Chris, Dec 16), not on this page. Old "start-list" tags stay harmless.
  { id: "photos", when: (p) => p === "pro" },
  { id: "stripe", when: (p) => p === "pro" },
];
// Steps that need their own HighLevel login. Locked ("ready once your account is built") until
// the build is done: tag "account-built" on their contact (the build adds it once their login
// email has gone out), or a link that already has their sub-account id (l).
export const LOGIN_STEPS = ["app", "idcheck", "stripe"];
export const BUILT_TAG = "account-built";
export const isBuilt = (tags = [], l = "") => tags.includes(BUILT_TAG) || !!clean(l) || tags.includes(okTag("app"));
// The build also leaves a note "Sub-account id: <id>" so old links (made before the build) get the Stripe button.
export function subAccountFromNotes(notes = []) {
  for (const n of notes) { const m = String(n.body || n.bodyText || "").match(/^Sub-account id: ([A-Za-z0-9]{6,40})\s*$/m); if (m) return m[1]; }
  return "";
}
export const STEP_IDS = STEPS.map((s) => s.id);

// ---- Website preview (the "Look at your new website" card at the top of the page) ----
// The build thread saves a private preview link as a contact note whose first line starts "Site preview link: <url>" and adds tag
// site-preview-ready. Newest note wins, so a new version is just a new note. Tags the page/server use:
//   site-preview-ready  a version is waiting for the owner      site-approved  owner tapped "Looks good, go ahead"
//   site-change-requested  owner sent changes (we clear it when the new version is ready)   site-round-<n>  one per change list sent
//   all-set  everything owed is done and checked (build thread adds it)
// Agreement: 2 rounds of changes before the site goes live. Only plans that get a website see the card.
export const SITE_PLANS = ["growth", "pro", "website"];
export const SITE_ROUNDS = 2;
const PREVIEW_HOST = /(^|\.)ardeonsystems\.com$/i;
// Only an https link on our own domain is ever shown as a button (a note is text anyone with GHL access could edit).
export function previewUrl(u) {
  try { const x = new URL(clean(u)); return x.protocol === "https:" && PREVIEW_HOST.test(x.hostname) && !x.username && !x.password && x.port === "" ? x.href : ""; } catch { return ""; }
}
// Newest "Site preview link:" note -> { id, url } (id = the note id: one email per version).
export function sitePreviewFromNotes(notes = []) {
  const hits = notes.map((n) => ({ n, b: String(n.body || n.bodyText || "") })).filter((x) => /^Site preview link:/i.test(x.b.trim()))
    .sort((a, b) => Date.parse(b.n.dateAdded || b.n.createdAt || 0) - Date.parse(a.n.dateAdded || a.n.createdAt || 0));
  for (const h of hits) { const url = previewUrl(h.b.trim().replace(/^Site preview link:\s*/i, "").split(/\s/)[0]); if (url) return { id: clean(h.n.id), url }; }
  return { id: "", url: "" };
}
export function siteInfo(plan, tags = [], preview = {}) {
  if (!SITE_PLANS.includes(plan)) return { has: false, state: "", url: "", round: 0, left: 0 };
  const round = tags.filter((t) => /^site-round-\d+$/.test(t)).length;
  const state = tags.includes("site-approved") ? "approved" : tags.includes("site-change-requested") ? "changes"
    : tags.includes("site-preview-ready") && preview.url ? "ready" : "";
  return { has: true, state, url: state === "ready" ? preview.url : "", round, left: Math.max(0, SITE_ROUNDS - round) };
}
// "start-<step>": the owner tapped Done. "start-<step>-ok": we checked it really happened
// (Claude's hourly check adds these: Google invite accepted, web address login checked, owner logged in to GHL).
export const doneTag = (id) => "start-" + id;
export function okTag(id) { return "start-" + id + "-ok"; }

export function stepsFor(plan, tags = [], l = "") {
  return STEPS.filter((s) => s.when(plan, tags, l)).map((s) => s.id);
}

// What the page gets back: first name, business name, plan, ticks, their own login email and
// their web address + where it's kept. Nothing else from the contact leaves GHL.
export function pageInfo(contact, l = "", extra = {}) {
  if (!okLoc(l)) l = "";
  if (!l && okLoc(extra.sub)) l = clean(extra.sub);
  const tags = (contact && contact.tags) || [];
  const plan = planFromTags(tags);
  const steps = stepsFor(plan, tags, l);
  return {
    first: clean(contact.firstName) || "there",
    business: clean(contact.companyName),
    plan,
    steps,
    done: steps.filter((id) => tags.includes(doneTag(id)) || tags.includes(okTag(id))),
    site: siteInfo(plan, tags, extra.preview || {}),
    allSet: tags.includes("all-set"),
    ok: steps.filter((id) => tags.includes(okTag(id))),
    built: isBuilt(tags, l),
    l,
    // Plain login lands on whatever page they used last (Settings > Business Profile for a new owner); this lands on the Dashboard.
    loginUrl: l ? "https://app.ardeonsystems.com/v2/location/" + l + "/dashboard" : "",
    idUrl: l && steps.includes("idcheck") ? "https://app.ardeonsystems.com/v2/location/" + l + "/settings/phone_system?tab=advanced-settings&childtab=kyc-verification" : "",
    stripeUrl: l && steps.includes("stripe") ? "https://app.ardeonsystems.com/v2/location/" + l + "/payments/integrations" : "",
    domain: steps.includes("domain") ? clean(extra.domain) : "",
    where: steps.includes("domain") ? clean(extra.where) : "",
    email: clean(contact.email),
    // GoDaddy access request (we send it from our GoDaddy account; the owner approves it from GoDaddy's email).
    // Tags we add: domain-request-sent, domain-request-expired (48-72 h passed), start-domain-ok (approved).
    // The owner's "send me a new one" tap adds domain-resend; we clear it when we send again.
    req: steps.includes("domain") ? { email: clean(extra.gdEmail) || clean(contact.email), sent: tags.includes("domain-request-sent"), expired: tags.includes("domain-request-expired"), resend: tags.includes("domain-resend"), failed: tags.includes("domain-request-failed") } : null,
  };
}

// From the welcome form note: which web address they own and where it's kept (see domainLines in submission-created).
// Label text (lower case, as the note writes it) -> key the start page knows. "Somewhere else" / "Not sure" -> "" (the page looks it up).
const WHERE_KEYS = { "godaddy": "godaddy", "squarespace": "squarespace", "wix": "wix", "namecheap": "namecheap", "porkbun": "porkbun", "cloudflare": "cloudflare",
  "ionos": "ionos", "network solutions": "networksolutions", "bluehost": "bluehost", "hostinger": "hostinger", "shopify": "shopify", "hostgator": "hostgator", "dynadot": "dynadot", "name.com": "namecom" };
export function domainFromNotes(notes = []) {
  const n = notes.find((x) => /^(Setup form answers|Website only: client form answers)/.test(String(x.body || x.bodyText || "")));
  if (!n) return {};
  const b = String(n.body || n.bodyText);
  const dm = b.match(/^Domain: (.+)$/m), wm = b.match(/^Kept at: (.+)$/m);
  const gm = b.match(/^GoDaddy sign-in email: (.+)$/m);
  const w = wm ? wm[1].toLowerCase() : "";
  const hit = Object.keys(WHERE_KEYS).find((k) => w.includes(k));
  const where = hit ? WHERE_KEYS[hit] : "";
  return { domain: dm ? dm[1].trim() : "", where, gdEmail: gm && !/^\(ask/.test(gm[1]) ? gm[1].trim() : "" };
}

// A real client of ours: in the Ardeon sub-account and tagged "client" by the welcome form.
export function isClient(contact, locationId) {
  return !!(contact && contact.id && contact.locationId === locationId && (contact.tags || []).includes("client"));
}
