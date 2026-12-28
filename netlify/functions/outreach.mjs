// /api/outreach: backs the Outreach tab on the owner page (Chris only). Header x-staff-key = STAFF_KEY.
//   GET           -> { today, follow, replied, counts, templates }  (only shops with a confirmed Facebook page, list kept in Blobs key "fb")
//   POST {action} -> sent / followed / replied / skip / undo (saved in Netlify Blobs store "outreach"), or setlist {list:[{shop,fb,phone,trade,site}]}
// Never touches HighLevel, never sends a message.
import { checkStaff } from "../lib/staff.mjs";
import { openStore } from "../lib/welcome-done.mjs";
import { todayPT } from "../lib/owner.mjs";
import { listFrom, buildView, applyOutreach, TEMPLATES, PER_DAY } from "../lib/outreach.mjs";

export const config = { path: "/api/outreach" };
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });
// start of today in Pacific time, as epoch ms
function dayStartPT() {
  const d = todayPT(); // "YYYY-MM-DD"
  for (const off of ["-08:00", "-07:00"]) { const t = Date.parse(d + "T00:00:00" + off); if (todayPTAt(t) === d && todayPTAt(t - 1) !== d) return t; }
  return Date.parse(d + "T00:00:00-08:00");
}
const todayPTAt = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

export default async (req) => {
  if (!checkStaff(req.headers.get("x-staff-key"))) return json({ error: "no" }, 404);
  let store; try { store = await openStore("outreach"); } catch { return json({ error: "storage" }, 503); }
  const state = (await store.get("state", { type: "json" }).catch(() => null)) || {};
  if (req.method === "POST") {
    try { const a = await req.json();
      if (a && a.action === "setlist") { const l = listFrom(a.list); if (!l.length) throw new Error("empty list"); await store.setJSON("fb", l); return json({ ok: true, count: l.length }); }
      await store.setJSON("state", applyOutreach(state, a || {}, new Date().toISOString())); return json({ ok: true }); }
    catch (e) { return json({ error: String(e.message || "bad").slice(0, 60) }, 400); }
  }
  if (req.method !== "GET") return json({ error: "bad" }, 405);
  try {
    const shops = listFrom(await store.get("fb", { type: "json" }).catch(() => null));
    return json({ ...buildView(shops, state, Date.now(), dayStartPT()), templates: TEMPLATES, perDay: PER_DAY });
  } catch (e) { return json({ error: "Couldn't load the list. Tap Try again." }, 502); }
};
