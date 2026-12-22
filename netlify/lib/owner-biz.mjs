// Business info for the owner page: plain fields, a list of "where I log in" links (never passwords), and document records.
// Pure logic so it can be tested without Netlify. Sensitive = the page hides these until "Show" is tapped.
export const FIELDS = [
  { g: "Company", k: "legalName", l: "Legal name" },
  { g: "Company", k: "brand", l: "Brand name" },
  { g: "Company", k: "entityType", l: "Type and state (like California LLC)" },
  { g: "Company", k: "entityNo", l: "State entity number", s: 1 },
  { g: "Company", k: "formed", l: "Date formed" },
  { g: "Company", k: "agent", l: "Registered agent" },
  { g: "Company", k: "ein", l: "EIN", s: 1 },
  { g: "Contact", k: "address", l: "Mailing address" },
  { g: "Contact", k: "phone", l: "Business phone" },
  { g: "Contact", k: "email", l: "Business email" },
  { g: "Money", k: "bank", l: "Bank name" },
  { g: "Money", k: "bankLast4", l: "Account last 4 digits only", s: 1 },
  { g: "Money", k: "taxPerson", l: "Tax person or accountant" },
  { g: "Insurance", k: "insurer", l: "Insurance company" },
  { g: "Insurance", k: "policyNo", l: "Policy number", s: 1 },
  { g: "Insurance", k: "renews", l: "Renewal date" },
  { g: "Other", k: "domain", l: "Where the domain is registered" },
  { g: "Other", k: "notes", l: "Notes" }
];
export const DOC_KINDS = ["Articles of Organization", "EIN letter", "Operating agreement", "Insurance", "Bank", "Tax", "Other"];
export const MAX_DOC = 4 * 1024 * 1024;
export const emptyBiz = () => ({ fields: {}, links: [], docs: [] });
const clean = (v) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim();
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function applyBiz(biz, a) {
  const b = JSON.parse(JSON.stringify(biz || emptyBiz()));
  b.fields ||= {}; b.links ||= []; b.docs ||= [];
  switch (a && a.action) {
    case "setFields": {
      const ok = new Set(FIELDS.map((f) => f.k));
      for (const [k, v] of Object.entries(a.values || {})) { if (!ok.has(k)) continue; const s = clean(v).slice(0, k === "notes" ? 600 : 200); if (s) b.fields[k] = s; else delete b.fields[k]; }
      break;
    }
    case "addLink": {
      const name = clean(a.name).slice(0, 60), url = clean(a.url).slice(0, 300), note = clean(a.note).slice(0, 120);
      if (!name) throw new Error("bad name");
      if (url && !/^https:\/\/[^\s]+$/i.test(url)) throw new Error("bad url");
      if (b.links.length >= 80) throw new Error("full");
      b.links.push({ id: rid(), name, url, note });
      break;
    }
    case "delLink": b.links = b.links.filter((l) => l.id !== a.id); break;
    case "delDoc": b.docs = b.docs.filter((d) => d.id !== a.id); break;
    default: throw new Error("bad action");
  }
  return b;
}

export function newDoc({ name, kind, size, type }) {
  const n = clean(name).replace(/[\\/]/g, "_").slice(0, 100);
  if (!n) throw new Error("bad name");
  if (!(size > 0) || size > MAX_DOC) throw new Error("too big");
  return { id: rid(), name: n, kind: DOC_KINDS.includes(kind) ? kind : "Other", size: Math.round(size), type: /^[\w.+-]+\/[\w.+-]+$/.test(type || "") ? type : "application/octet-stream", at: new Date().toISOString() };
}
