// "Start onboarding" button on the owner page: checks the inputs and builds the pieces. Pure logic (no network).
export const PLAN_TAGS = { starter: "plan-starter", growth: "plan-growth", pro: "plan-pro", website: "plan-website" };
export const MANUAL_STEPS = ["idcheck", "domain", "google"];
export const REQ_TAG = "build-requested";
const clean = (v) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim();

export function phoneKey10(raw) {
  const d = clean(raw).replace(/\D/g, "");
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d[0] === "1") return "+" + d;
  return "";
}

// { shop, owner, email, cell, plan } from the form -> what we save, or throws "bad ..."
export function onboardInput(b) {
  const shop = clean(b.shop).slice(0, 80), owner = clean(b.owner).slice(0, 80), email = clean(b.email).toLowerCase().slice(0, 120);
  const phone = phoneKey10(b.cell), plan = clean(b.plan).toLowerCase();
  if (!shop) throw new Error("bad shop");
  if (!owner) throw new Error("bad owner");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("bad email");
  if (!phone) throw new Error("bad cell");
  if (!PLAN_TAGS[plan]) throw new Error("bad plan");
  const parts = owner.split(/\s+/);
  return { shop, owner, email, phone, plan, first: parts[0], last: parts.slice(1).join(" ") };
}

export function onboardNote(i, paid, when) {
  return ["Start onboarding requested from the owner page", "", "Shop: " + i.shop, "Owner: " + i.owner, "Plan: " + i.plan, "Payment found: " + paid, "Requested: " + when,
    "Build the sub-account when this tag is found (build-requested). In person: bare account first (in-person-signup-order)."].join("\n");
}
