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
  { id: "app", when: (p) => p !== "website" },
  { id: "line", when: () => true },
  { id: "google", when: (p, t) => p !== "website" && t.includes("google-access-todo") },
  { id: "domain", when: (p, t) => t.includes("domain-access-todo") },
  { id: "list", when: (p) => p !== "website" },
  { id: "photos", when: (p) => p === "pro" },
  { id: "stripe", when: (p, t, l) => p === "pro" && !!l },
];
export const STEP_IDS = STEPS.map((s) => s.id);
export const doneTag = (id) => "start-" + id;

export function stepsFor(plan, tags = [], l = "") {
  return STEPS.filter((s) => s.when(plan, tags, l)).map((s) => s.id);
}

// What the page gets back. Only the first name, business name, plan and ticks:
// nothing else from the contact leaves GHL.
export function pageInfo(contact, l = "") {
  if (!okLoc(l)) l = "";
  const tags = (contact && contact.tags) || [];
  const plan = planFromTags(tags);
  const steps = stepsFor(plan, tags, l);
  return {
    first: clean(contact.firstName) || "there",
    business: clean(contact.companyName),
    plan,
    steps,
    done: steps.filter((id) => tags.includes(doneTag(id))),
    stripeUrl: l && steps.includes("stripe") ? "https://app.ardeonsystems.com/v2/location/" + l + "/payments/integrations" : "",
  };
}

// A real client of ours: in the Ardeon sub-account and tagged "client" by the welcome form.
export function isClient(contact, locationId) {
  return !!(contact && contact.id && contact.locationId === locationId && (contact.tags || []).includes("client"));
}
