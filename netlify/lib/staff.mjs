// Staff view (Chris + Claude only): one page that lists every client and how far they got
// through setup, and opens any client's start page "with them". Link = /staff.html#k=<STAFF_KEY>.
// STAFF_KEY is a Netlify environment variable (a long random string). Not set = the page is off.
import { timingSafeEqual } from "node:crypto";

export function checkStaff(key) {
  const want = process.env.STAFF_KEY || "";
  const got = String(key || "");
  if (want.length < 24 || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(got));
}

const clean = (v) => (v == null ? "" : String(v).trim());

// One row for the list: what's done, what's still open, what's locked behind the account build.
export function rowFor(contact, info) {
  const left = info.steps.filter((s) => !info.done.includes(s));
  return {
    id: contact.id,
    name: [clean(contact.firstName), clean(contact.lastName)].filter(Boolean).join(" ") || "(no name)",
    business: clean(contact.companyName),
    plan: info.plan || "?",
    added: contact.dateAdded || "",
    email: clean(contact.email),
    phone: clean(contact.phone),
    built: info.built,
    form: (contact.tags || []).some((t) => t === "welcome-form" || t === "website-form"),
    req: (contact.tags || []).includes("build-requested"),
    steps: info.steps.map((id) => ({ id, done: info.done.includes(id), ok: info.ok.includes(id), locked: !info.built && ["app", "idcheck", "stripe"].includes(id) && !info.done.includes(id) })),
    left,
  };
}

// Half-done welcome forms saved on the server that haven't become a client yet.
export function strayDrafts(drafts, clients) {
  const emails = new Set(clients.map((c) => clean(c.email).toLowerCase()).filter(Boolean));
  const phones = new Set(clients.map((c) => clean(c.phone).replace(/\D/g, "").slice(-10)).filter((p) => p.length === 10));
  return drafts.filter((d) => {
    const e = clean(d.data.email).toLowerCase(), p = clean(d.data.cell).replace(/\D/g, "").slice(-10);
    return !(e && emails.has(e)) && !(p.length === 10 && phones.has(p));
  });
}
