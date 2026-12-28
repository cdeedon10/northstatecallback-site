// /api/outreach: backs the Outreach tab on the owner page (Chris only). Header x-staff-key = STAFF_KEY.
//   GET           -> { today, follow, replied, counts, templates }  (shops from the HighLevel Sales pipeline "To call" stage)
//   POST {action} -> sent / followed / replied / skip / undo (saved in Netlify Blobs store "outreach"; nothing is sent anywhere)
// Reads HighLevel only. Never writes to HighLevel, never sends a message.
import { checkStaff } from "../lib/staff.mjs";
import { openStore } from "../lib/welcome-done.mjs";
import { SALES_PIPELINE, SALES_STAGES, todayPT } from "../lib/owner.mjs";
import { shopFrom, buildView, applyOutreach, TEMPLATES, PER_DAY } from "../lib/outreach.mjs";

export const config = { path: "/api/outreach" };
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });
const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";
const TO_CALL = (SALES_STAGES.find((s) => /to call/i.test(s[1])) || [])[0];

let CACHE = { at: 0, shops: null };
async function shopsNow() {
  if (CACHE.shops && Date.now() - CACHE.at < 5 * 60000) return CACHE.shops;
  const out = []; let after = "", afterId = "";
  for (let i = 0; i < 6; i++) {
    const q = "/opportunities/search?location_id=" + LOCATION() + "&pipeline_id=" + SALES_PIPELINE + "&pipeline_stage_id=" + TO_CALL + "&status=open&limit=100" + (after ? "&startAfter=" + after + "&startAfterId=" + afterId : "");
    const res = await fetch("https://services.leadconnectorhq.com" + q, { headers: { Authorization: "Bearer " + process.env.GHL_TOKEN, Version: "2021-07-28", Accept: "application/json" } });
    if (!res.ok) throw new Error("HighLevel " + res.status);
    const j = await res.json();
    for (const o of j.opportunities || []) { const s = shopFrom(o); if (s) out.push(s); }
    if (!j.meta || !j.meta.nextPage || !(j.opportunities || []).length) break;
    after = j.meta.startAfter; afterId = j.meta.startAfterId;
  }
  CACHE = { at: Date.now(), shops: out };
  return out;
}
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
    try { const a = await req.json(); await store.setJSON("state", applyOutreach(state, a || {}, new Date().toISOString())); return json({ ok: true }); }
    catch (e) { return json({ error: String(e.message || "bad").slice(0, 60) }, 400); }
  }
  if (req.method !== "GET") return json({ error: "bad" }, 405);
  try {
    const shops = await shopsNow();
    return json({ ...buildView(shops, state, Date.now(), dayStartPT()), templates: TEMPLATES, perDay: PER_DAY });
  } catch (e) { return json({ error: "Couldn't reach HighLevel. Tap Try again." }, 502); }
};
