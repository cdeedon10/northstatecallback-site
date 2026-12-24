// Welcome form "Find your business on Google": fills name, address, phone, website and hours
// from their Google listing so the owner only checks them.
//   GET /api/place-fill?q=<name and town>  -> up to 5 matches {id, name, address}
//   GET /api/place-fill?id=<place id>       -> {name, address, phone, website, hours, maps, trade}
// Uses the same Places API (New) key as the SEO scan (Netlify env PLACES_KEY or GOOGLE_KEY).
// COST GUARD ($0, Chris's rule). Google gives each SKU its own free amount every month:
//   search = "Text Search Pro" (5,000 free a month)      -> at most SEARCH_DAY a day (~1,240 a month)
//   pick   = "Place Details Enterprise" (1,000 free)     -> at most PICK_DAY a day (~620 a month)
// The SEO scan uses "Text Search Enterprise", a different SKU, so the two don't share a free amount.
// Over the day's limit -> {busy:true} and the form just asks them to type it (nothing breaks).
// Off switch: Netlify env PLACE_FILL_OFF=yes.

export const config = { path: "/api/place-fill" };
export const SEARCH_DAY = 40, PICK_DAY = 20;
const API = "https://places.googleapis.com/v1/";
const clean = (v) => (v == null ? "" : String(v).trim());

// "Monday: 7:00 AM – 5:00 PM" x7 -> "Mon-Fri 7:00 AM-5:00 PM; Sat-Sun Closed"
export function shortHours(lines = []) {
  const days = []; const ab = { Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed", Thursday: "Thu", Friday: "Fri", Saturday: "Sat", Sunday: "Sun" };
  for (const l of lines) {
    const m = String(l).match(/^(\w+):\s*(.*)$/); if (!m || !ab[m[1]]) return "";
    days.push([ab[m[1]], m[2].replace(/ | /g, " ").replace(/\s*[–-]\s*/g, "-").trim()]);
  }
  const out = [];
  for (let i = 0; i < days.length; ) {
    let j = i; while (j + 1 < days.length && days[j + 1][1] === days[i][1]) j++;
    out.push((j > i ? days[i][0] + "-" + days[j][0] : days[i][0]) + " " + days[i][1]);
    i = j + 1;
  }
  return out.join("; ");
}

// Only a real street address ("123 Main St, ..."). Service-area businesses show just a town: leave it for them to type.
export const streetAddress = (a) => (/^\d+\s+\S/.test(clean(a)) ? clean(a).replace(/, USA$/, "") : "");

// Which kind of shop this is, from Google's category (e.g. "Septic system service", "Excavating contractor"). Picks the emergency
// choices on the Pro form step. Unknown / mixed -> "" (the form then shows neutral choices, never plumbing ones by mistake).
export function tradeKey(p = {}) {
  // Google's category AND the shop's own name (a septic + backhoe shop is often filed as just "General contractor").
  const t = (clean(p.primaryTypeDisplayName && p.primaryTypeDisplayName.text) + " " + clean(p.primaryType) + " " + (p.types || []).join(" ") + " " + clean(p.displayName && p.displayName.text)).toLowerCase().replace(/_/g, " ");
  const septic = /septic|sewer|drain clean|rooter/.test(t), dig = /excavat|grading|backhoe|trench|earth ?moving|forestry|land clearing|tree service|site work/.test(t);
  if (septic && dig) return "septic-excavation";
  if (septic) return "septic";
  if (dig) return "excavation";
  if (/plumb/.test(t)) return "plumbing";
  if (/electric/.test(t)) return "electrical";
  if (/hvac|heating|air condition|cooling|furnace|\bair\b/.test(t)) return "hvac";
  if (/roof/.test(t)) return "roofing";
  if (/concrete|paving|asphalt|masonry/.test(t)) return "concrete";
  if (/general contractor|construction|remodel|builder|home improvement/.test(t)) return "general";
  return "";
}

export function pickOut(p = {}) {
  return {
    trade: tradeKey(p),
    name: clean(p.displayName && p.displayName.text),
    address: streetAddress(p.formattedAddress),
    phone: clean(p.nationalPhoneNumber),
    website: clean(p.websiteUri),
    hours: shortHours((p.regularOpeningHours && p.regularOpeningHours.weekdayDescriptions) || []),
    maps: /^https:\/\/(maps\.google\.com|www\.google\.com\/maps|maps\.app\.goo\.gl|goo\.gl)/.test(clean(p.googleMapsUri)) ? clean(p.googleMapsUri) : "",
  };
}

// One counter per kind per Pacific day, in Netlify Blobs.
export async function takeOne(store, kind, limit, now = new Date()) {
  const day = now.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const key = "count/" + kind + "/" + day;
  const n = Number((await store.get(key)) || 0);
  if (n >= limit) return false;
  await store.set(key, String(n + 1));
  return true;
}

async function google(path, init, key, mask) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(API + path, { ...init, signal: ctl.signal, headers: { "content-type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": mask } });
    if (!r.ok) { console.log("place-fill google " + r.status); return null; }
    return await r.json();
  } catch (e) { console.log("place-fill google " + e.message); return null; } finally { clearTimeout(t); }
}

const json = (o, s = 200) => Response.json(o, { status: s, headers: { "Cache-Control": "no-store" } });

export default async (req) => {
  const key = process.env.PLACES_KEY || process.env.GOOGLE_KEY || "";
  if (!key || process.env.PLACE_FILL_OFF === "yes") return json({ off: true });
  const u = new URL(req.url);
  const q = clean(u.searchParams.get("q")).slice(0, 120), id = clean(u.searchParams.get("id"));
  let store; try { const { getStore } = await import("@netlify/blobs"); store = getStore({ name: "place-fill", consistency: "strong" }); } catch (e) { return json({ off: true }); }
  if (id) {
    if (!/^[A-Za-z0-9_-]{10,300}$/.test(id)) return json({ error: "bad" }, 400);
    if (!(await takeOne(store, "pick", PICK_DAY))) return json({ busy: true });
    const p = await google("places/" + id, { method: "GET" }, key, "id,displayName,formattedAddress,nationalPhoneNumber,websiteUri,regularOpeningHours,googleMapsUri,primaryType,primaryTypeDisplayName,types");
    return p ? json(pickOut(p)) : json({ fail: true });
  }
  if (q.length < 3) return json({ error: "Type your business name and town." }, 400);
  if (!(await takeOne(store, "search", SEARCH_DAY))) return json({ busy: true });
  const r = await google("places:searchText", { method: "POST", body: JSON.stringify({ textQuery: q, pageSize: 5, regionCode: "us" }) }, key,
    "places.id,places.displayName,places.formattedAddress");
  if (!r) return json({ fail: true });
  return json({ matches: (r.places || []).map((p) => ({ id: p.id, name: clean(p.displayName && p.displayName.text), address: clean(p.formattedAddress).replace(/, USA$/, "") })) });
};
