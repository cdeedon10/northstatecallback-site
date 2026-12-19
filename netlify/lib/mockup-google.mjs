// Google Places (New) calls for instant sample websites.
// Google's rules: we may keep only the place ID. Everything else (name, phone, photos, reviews)
// is fetched fresh each time a sample page is opened, and shown with credit to Google and authors.
// Cost guard ($0 rule): every Google call takes one from a daily count in Netlify Blobs (fails closed).
import { pickTrade, stockPhotos } from "./mockup-trades.mjs";

const API = "https://places.googleapis.com/v1/";
export const LIMITS = { build: 25, view: 60, photo: 400 }; // per Pacific day
export const DETAIL_FIELDS = "id,displayName,formattedAddress,shortFormattedAddress,addressComponents,nationalPhoneNumber,internationalPhoneNumber,rating,userRatingCount,regularOpeningHours,reviews,photos,googleMapsUri,primaryType,primaryTypeDisplayName,types,businessStatus,websiteUri,pureServiceAreaBusiness";
const UA = "Mozilla/5.0 (compatible; ArdeonSample/1.0; +https://ardeonsystems.com)";
const GHOSTS = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.com|g\.co)$/i;

export const placesKey = () => process.env.PLACES_KEY || process.env.GOOGLE_KEY || "";

export async function store() {
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "mockups", consistency: "strong" });
}

// One from today's count. false = used up, or the count can't be read.
export async function take(st, kind, now = new Date()) {
  try {
    const day = now.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
    const key = "count/" + kind + "/" + day;
    const n = Number((await st.get(key)) || 0);
    if (n >= (LIMITS[kind] || 0)) return false;
    await st.set(key, String(n + 1));
    return true;
  } catch (e) { console.log("mockup count " + e.message); return false; }
}

export async function google(path, { method = "GET", body, mask } = {}) {
  const key = placesKey(); if (!key) return null;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 7000);
  try {
    const h = { "X-Goog-Api-Key": key };
    if (mask) h["X-Goog-FieldMask"] = mask;
    if (body) h["content-type"] = "application/json";
    const r = await fetch(API + path, { method, body: body ? JSON.stringify(body) : undefined, headers: h, signal: ctl.signal });
    if (!r.ok) { console.log("mockup google " + r.status + " " + (await r.text()).slice(0, 200)); return null; }
    return await r.json();
  } catch (e) { console.log("mockup google " + e.message); return null; } finally { clearTimeout(t); }
}

// Maps link (short or long) -> { name, lat, lng }
export async function readMapsLink(raw) {
  let u; try { u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw); } catch { return null; }
  for (let i = 0; i < 4 && GHOSTS.test(u.hostname) && !/\/maps\/place\//.test(u.pathname) && !u.searchParams.get("q"); i++) {
    try {
      const r = await fetch(u, { redirect: "manual", headers: { "user-agent": UA } });
      const loc = r.headers.get("location"); if (!loc) break;
      const n = new URL(loc, u); if (!GHOSTS.test(n.hostname)) break; u = n;
    } catch { break; }
  }
  if (!GHOSTS.test(u.hostname)) return null;
  const pid = u.searchParams.get("query_place_id") || ((u.searchParams.get("q") || "").match(/place_id:([\w-]+)/) || [])[1];
  if (pid) return { placeId: pid };
  const m = u.pathname.match(/\/maps\/place\/([^/]+)/);
  const name = m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : u.searchParams.get("q") || u.searchParams.get("query");
  const at = (u.pathname + u.search).match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || (u.pathname + u.search).match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (!name) return null;
  return { name: name.trim(), lat: at ? +at[1] : null, lng: at ? +at[2] : null };
}

// What Chris pasted -> a place ID. Uses the "IDs only" text search, which Google doesn't charge for.
export async function findPlaceId(input) {
  const q = String(input || "").trim().slice(0, 600);
  const id = q.match(/^(ChIJ[\w-]{10,}|GhIJ[\w-]{10,})$/);
  if (id) return { placeId: id[1] };
  let textQuery = q, bias = null;
  const url = (q.match(/https?:\/\/\S+/) || [])[0] || (/^(maps\.app\.goo\.gl|goo\.gl|maps\.google\.com|www\.google\.com)\//i.test(q) ? q : "");
  if (url) {
    const m = await readMapsLink(url);
    if (!m) return { error: "I couldn't read that Google Maps link. Try the business name and town instead." };
    if (m.placeId) return { placeId: m.placeId };
    textQuery = m.name;
    if (m.lat != null) bias = { circle: { center: { latitude: m.lat, longitude: m.lng }, radius: 2000 } };
  } else {
    const d = q.replace(/\D/g, "");
    if (d.length >= 10 && q.replace(/[\d\s()+.-]/g, "").length < 2) textQuery = "+1 " + d.slice(-10);
  }
  const r = await google("places:searchText", { method: "POST", mask: "places.id", body: { textQuery, pageSize: 1, regionCode: "us", ...(bias ? { locationBias: bias } : {}) } });
  if (!r) return { error: "Google didn't answer. Try again in a minute." };
  const p = (r.places || [])[0];
  return p ? { placeId: p.id } : { error: "Google found no business for that. Try the business name and town." };
}

const comp = (p, type, short) => { const c = (p.addressComponents || []).find((a) => (a.types || []).includes(type)); return c ? (short ? c.shortText : c.longText) : ""; };
const STATES = { CA: "CA" };

// Google's answer -> the data the page needs.
export function toShop(p, rec = {}) {
  const town = comp(p, "locality") || comp(p, "postal_town") || comp(p, "administrative_area_level_2").replace(/ County$/, "");
  const state = comp(p, "administrative_area_level_1", true);
  const tel = String(p.internationalPhoneNumber || "").replace(/[^\d+]/g, "");
  const reviews = (p.reviews || [])
    .filter((r) => (r.rating || 0) >= 4 && r.text && r.text.text)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.text.text.length > 60) - (a.text.text.length > 60))
    .map((r) => ({ name: (r.authorAttribution && r.authorAttribution.displayName) || "Google user", uri: (r.authorAttribution && r.authorAttribution.uri) || "", rating: r.rating, text: r.text.text.trim(), when: r.relativePublishTimeDescription || "" }));
  const own = (p.photos || []).slice(0, 10).map((ph) => {
    const a = (ph.authorAttributions || [])[0] || {};
    return { src: "/mockup-img?n=" + encodeURIComponent(ph.name), author: a.displayName || "", authorUri: a.uri || "", w: ph.widthPx || 0, h: ph.heightPx || 0 };
  });
  // Hero photo: Chris can pick one by number (rec.heroPhoto, 1 = Google's first). Otherwise the first big
  // landscape photo (a wide hero crops portrait photos badly). It moves to the front; the rest keep their order.
  const want = Number(rec.heroPhoto) || 0;
  let hi = want >= 1 && want <= own.length ? want - 1 : own.findIndex((x) => x.w >= 1000 && x.w / (x.h || 1) >= 1.3);
  if (hi > 0) own.unshift(...own.splice(hi, 1));
  const heroFocus = Math.min(100, Math.max(0, Number.isFinite(Number(rec.heroFocus)) && rec.heroFocus !== undefined && rec.heroFocus !== "" ? Number(rec.heroFocus) : 62));
  const tr = rec.trade || pickTrade(p);
  // Fewer than 6 Google photos: fill up to 8 with labeled example photos for the trade.
  const photos = own.length >= 6 ? own : [...own, ...stockPhotos(tr).slice(0, 8 - own.length)];
  // Chris can change the town and phone shown (our own saved values, not Google's).
  const townShown = String(rec.townShown || "").trim(), phoneShown = String(rec.phoneShown || "").replace(/\D/g, "").slice(-10);
  const ph = phoneShown.length === 10 ? { phone: `(${phoneShown.slice(0, 3)}) ${phoneShown.slice(3, 6)}-${phoneShown.slice(6)}`, tel: "+1" + phoneShown } : null;
  const tw = townShown || town;
  return {
    slug: rec.slug || "", name: (p.displayName && p.displayName.text) || rec.name || "",
    phone: ph ? ph.phone : p.nationalPhoneNumber || "", tel: ph ? ph.tel : tel, town: tw, state: STATES[state] || state,
    address: p.pureServiceAreaBusiness || townShown ? "" : String(p.formattedAddress || "").replace(/, USA$/, ""),
    area: tw ? tw + (state ? ", " + state : "") : "",
    rating: typeof p.rating === "number" ? p.rating : 0, count: p.userRatingCount || 0,
    hours: ((p.regularOpeningHours && p.regularOpeningHours.weekdayDescriptions) || []).map((h) => String(h).replace(/[  ]/g, " ")),
    heroFocus, reviews, photos, stock: photos.some((x) => x.stock), mapsUri: p.googleMapsUri || "", trade: tr,
  };
}

export function slugify(name) {
  return String(name || "shop").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "shop";
}
