// /api/staff: backs staff.html (Chris + Claude). Needs header x-staff-key = Netlify env STAFF_KEY.
//   GET            -> { clients: [row...], drafts: [...] }   every client + how far they got
//   GET ?c=<id>    -> { row, answers, startLink, withLink }  one client in detail (their welcome form answers)
//   POST {c, step, done} -> staff ticks/unticks a step for them (GHL tag start-<step>); step "built" = account built tag
import { checkStaff, rowFor, strayDrafts } from "../lib/staff.mjs";
import { startSecret, startLink, pageInfo, isClient, STEP_IDS, doneTag, domainFromNotes, subAccountFromNotes, BUILT_TAG } from "../lib/start-page.mjs";
import { openStore } from "../lib/welcome-done.mjs";

export const config = { path: "/api/staff" };
const API = "https://services.leadconnectorhq.com";
const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

async function ghl(path, body, method = body === undefined ? "GET" : "POST") {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: "Bearer " + process.env.GHL_TOKEN, Version: "2021-07-28", "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(method + " " + path.split("?")[0] + " " + res.status + " " + text.slice(0, 200));
  return text ? JSON.parse(text) : {};
}
const withLink = (u) => u + "&with=1";

export default async (req) => {
  if (!checkStaff(req.headers.get("x-staff-key")) || !process.env.GHL_TOKEN || !startSecret()) return json({ error: "no" }, 404);
  const url = new URL(req.url);
  try {
    if (req.method === "GET") {
      const c = url.searchParams.get("c");
      if (c) {
        const r = await ghl("/contacts/" + encodeURIComponent(c));
        const contact = r.contact || r;
        if (!isClient(contact, LOCATION())) return json({ error: "not a client" }, 404);
        const notes = (await ghl("/contacts/" + c + "/notes")).notes || [];
        const info = pageInfo(contact, "", { ...domainFromNotes(notes), sub: subAccountFromNotes(notes) });
        const a = notes.find((n) => /^Setup form answers/.test(String(n.body || n.bodyText || "")));
        const link = startLink(startSecret(), c, info.l);
        return json({ domain: info.domain || "", where: info.where || "", row: rowFor(contact, info), answers: a ? String(a.body || a.bodyText) : "", startLink: link, withLink: withLink(link), tags: (contact.tags || []).filter((t) => /^(start-|plan-|account-built|domain-|google-|no-app|change-request)/.test(t)) });
      }
      const r = await ghl("/contacts/search", { locationId: LOCATION(), pageLimit: 100, filters: [{ field: "tags", operator: "eq", value: "client" }] });
      const contacts = (r.contacts || []).sort((a, b) => Date.parse(b.dateAdded || 0) - Date.parse(a.dateAdded || 0)).slice(0, 60);
      const clients = contacts.map((ct) => rowFor(ct, pageInfo(ct)));
      let drafts = [];
      try {
        const store = await openStore("form-draft");
        const { blobs } = await store.list();
        const all = [];
        for (const b of blobs.slice(0, 50)) { const d = await store.get(b.key, { type: "json" }); if (d && d.data && Date.now() - Date.parse(d.at) < 30 * 864e5) all.push(d); }
        drafts = strayDrafts(all, clients).map((d) => ({ at: d.at, form: d.form, name: d.data["owner-name"] || "", business: d.data["business-name"] || "", email: d.data.email || "", cell: d.data.cell || "", answers: d.data }));
      } catch (e) { console.log("staff drafts: " + e.message); }
      return json({ clients, drafts });
    }
    if (req.method === "POST") {
      let b; try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
      const { c, step } = b || {};
      const tag = step === "built" ? BUILT_TAG : STEP_IDS.includes(step) ? doneTag(step) : "";
      if (!tag || !/^[A-Za-z0-9]{6,40}$/.test(String(c || ""))) return json({ error: "bad" }, 400);
      const r = await ghl("/contacts/" + c);
      if (!isClient(r.contact || r, LOCATION())) return json({ error: "not a client" }, 404);
      await ghl("/contacts/" + c + "/tags", { tags: [tag] }, b.done === false ? "DELETE" : "POST");
      return json({ ok: true });
    }
  } catch (e) { console.log("staff: " + e.message); return json({ error: "try again", detail: String(e.message).slice(0, 300) }, 502); }
  return json({ error: "bad" }, 405);
};
