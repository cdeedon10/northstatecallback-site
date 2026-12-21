// Chris's private sample builder (/builder). Needs the Netlify env var MOCKUP_KEY (the password).
//   POST {key, q}        q = Google Maps link, place ID, phone, or name + town -> builds a sample
//   POST {key, list:1}   -> every sample built, newest first
//   POST {key, remove}   -> takes one sample down
// A sample keeps only {slug, placeId, name, town, trade, at} (name/town for the list).
import { store, take, google, findPlaceId, toShop, slugify, placesKey, LIMITS } from "../lib/mockup-google.mjs";
import { TRADE_KEYS } from "../lib/mockup-trades.mjs";
import { checkStaff } from "../lib/staff.mjs";

export const config = { path: "/api/mockup-build" };
const json = (o, s = 200) => Response.json(o, { status: s, headers: { "cache-control": "no-store" } });
const BASIC = "id,displayName,addressComponents,primaryType,primaryTypeDisplayName,types,businessStatus,websiteUri,nationalPhoneNumber,internationalPhoneNumber,googleMapsUri,formattedAddress,pureServiceAreaBusiness";

function same(a, b) { const x = String(a || ""), y = String(b || ""); if (x.length !== y.length) return false; let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return d === 0; }

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const pass = process.env.MOCKUP_KEY || "";
  // The owner page signs in with the staff key, so one key opens both pages.
  let b; try { b = await req.json(); } catch { b = {}; }
  if (!pass && !process.env.STAFF_KEY) return json({ error: "The builder isn't turned on yet (no password set)." }, 503);
  if (!(pass && same(b.key, pass)) && !checkStaff(b.key)) { await new Promise((r) => setTimeout(r, 800)); return json({ error: "Wrong password." }, 401); }
  let st; try { st = await store(); } catch { return json({ error: "Storage isn't available. Try again." }, 503); }

  if (b.list) {
    const { blobs } = await st.list({ prefix: "site/" });
    const all = (await Promise.all(blobs.map((x) => st.get(x.key, { type: "json" }).catch(() => null)))).filter(Boolean).sort((a, c) => (c.at || 0) - (a.at || 0));
    return json({ sites: all, limits: LIMITS });
  }
  if (b.remove) {
    const slug = String(b.remove); if (!/^[a-z0-9-]{1,70}$/.test(slug)) return json({ error: "bad" }, 400);
    await st.delete("site/" + slug); return json({ ok: true });
  }
  if (b.slug && (b.trade || "townShown" in b || "phoneShown" in b || "heroPhoto" in b || "heroFocus" in b)) {
    const slug = String(b.slug);
    if (!/^[a-z0-9-]{1,70}$/.test(slug)) return json({ error: "bad" }, 400);
    const rec = await st.get("site/" + slug, { type: "json" }); if (!rec) return json({ error: "Not found" }, 404);
    if (b.trade) { const t = String(b.trade); if (!TRADE_KEYS.includes(t)) return json({ error: "bad" }, 400); rec.trade = t; }
    if ("townShown" in b) {
      const tw = String(b.townShown || "").replace(/[<>"]/g, "").trim().slice(0, 40);
      if (tw) rec.townShown = tw; else delete rec.townShown;
    }
    if ("heroPhoto" in b) { const n = Math.round(Number(b.heroPhoto) || 0); if (n < 0 || n > 10) return json({ error: "bad" }, 400); if (n) rec.heroPhoto = n; else delete rec.heroPhoto; }
    if ("heroFocus" in b) { const f = b.heroFocus === "" || b.heroFocus === null ? null : Math.round(Number(b.heroFocus)); if (f === null) delete rec.heroFocus; else if (!(f >= 0 && f <= 100)) return json({ error: "bad" }, 400); else rec.heroFocus = f; }
    if ("phoneShown" in b) {
      const d = String(b.phoneShown || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
      if (d && d.length !== 10) return json({ error: "Phone needs 10 digits." }, 400);
      if (d) rec.phoneShown = d; else delete rec.phoneShown;
    }
    await st.setJSON("site/" + slug, rec); return json({ ok: true, site: rec });
  }

  const q = String(b.q || "").trim();
  if (q.length < 3) return json({ error: "Paste a Google Maps link, place ID or phone number." }, 400);
  if (!placesKey()) return json({ error: "No Google key on the site yet." }, 503);
  if (!(await take(st, "build"))) return json({ error: "That's today's limit of " + LIMITS.build + " samples. Try again tomorrow." }, 429);
  const f = await findPlaceId(q);
  if (f.error) return json({ error: f.error }, 400);
  const p = await google("places/" + encodeURIComponent(f.placeId), { mask: BASIC });
  if (!p) return json({ error: "Google didn't answer. Try again in a minute." }, 502);
  const shop = toShop(p);
  const { blobs } = await st.list({ prefix: "site/" });
  const have = (await Promise.all(blobs.map((x) => st.get(x.key, { type: "json" }).catch(() => null)))).filter(Boolean);
  const dupe = have.find((r) => r.placeId === p.id);
  if (dupe) return json({ site: dupe, again: true, website: p.websiteUri || "", closed: p.businessStatus && p.businessStatus !== "OPERATIONAL" ? p.businessStatus : "" });
  let slug = slugify(shop.name), n = 2; const taken = new Set(have.map((r) => r.slug));
  while (taken.has(slug)) slug = slugify(shop.name) + "-" + n++;
  const rec = { slug, placeId: p.id, name: shop.name, town: shop.town, trade: shop.trade, at: Date.now() };
  await st.setJSON("site/" + slug, rec);
  return json({ site: rec, website: p.websiteUri || "", closed: p.businessStatus && p.businessStatus !== "OPERATIONAL" ? p.businessStatus : "" });
};
