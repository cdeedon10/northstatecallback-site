// Free SEO scan for ardeonsystems.com/seo-scan.
// The visitor types their business name and city (or pastes a Google Maps link, or just a website).
// We look the business up on Google (Places API), check its star rating, reviews and profile,
// see where it ranks for "<trade> in <town>" next to the top 3, load the website and run real
// checks on it, get Google's phone speed score, and look for social page links.
// Nothing is made up: a part that can't be checked is left out of the score and said so.
// Keys live in Netlify env vars only (this repo is public): PLACES_KEY (Places API New) and
// PSI_KEY (PageSpeed Insights), or one GOOGLE_KEY for both. No key = that part is skipped.
// Cost guard: each full scan uses 2 Places "Text Search" calls. At most DAILY_GOOGLE scans a day use
// Google (counted in Netlify Blobs, Pacific time); after that the scan is website-only until tomorrow.
// 15 a day = at most ~930 Enterprise calls a month, inside Google's 1,000 free.
// Safety: only http/https on normal ports, no private or local addresses, every redirect re-checked,
// short timeouts, and at most 2 MB read.

import { lookup } from "node:dns/promises";
import net from "node:net";
import { getStore } from "@netlify/blobs";

export const config = { path: "/api/seo-scan" };

const UA = "Mozilla/5.0 (compatible; ArdeonSEOScan/1.0; +https://ardeonsystems.com/seo-scan)";
const MAX_BYTES = 2_000_000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const x = ip.toLowerCase();
  if (x.startsWith("::ffff:")) return privateIp(x.slice(7));
  return x === "::" || x === "::1" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe80") || x.startsWith("ff");
}

async function safeUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  if (u.username || u.password) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!host.includes(".") || /\.(local|internal|localhost)$/i.test(host)) return null;
  try {
    const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  } catch { return null; }
  return u;
}

// fetch with manual redirects (each hop re-checked), a time limit and a size limit
async function getPage(start, ms) {
  const t0 = Date.now();
  let url = start, res, hops = 0;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    while (true) {
      const ok = await safeUrl(url.href);
      if (!ok) throw new Error("blocked");
      res = await fetch(url, { redirect: "manual", signal: ctl.signal, headers: { "user-agent": UA, accept: "text/html,*/*" } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location") && hops < 5) {
        url = new URL(res.headers.get("location"), url); hops++; continue;
      }
      break;
    }
    const firstByte = Date.now() - t0;
    let text = "";
    if (res.body) {
      const reader = res.body.getReader(); const dec = new TextDecoder(); let n = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        n += value.length; text += dec.decode(value, { stream: true });
        if (n > MAX_BYTES) { ctl.abort(); break; }
      }
    }
    return { res, url, text, firstByte, total: Date.now() - t0 };
  } finally { clearTimeout(timer); }
}

async function exists(u, ms) {
  try { const p = await getPage(u, ms); return p.res.status === 200 && p.text.length > 0 ? p.text : null; } catch { return null; }
}

const strip = (s) => s.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ");
const metaContent = (html, re) => { const m = html.match(re); return m ? m[1].trim() : null; };
function metaByName(html, name) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const t of tags) {
    if (new RegExp(`(name|property)\\s*=\\s*["']${name}["']`, "i").test(t)) {
      const c = t.match(/content\s*=\s*["']([^"']*)["']/i); return c ? c[1].trim() : "";
    }
  }
  return null;
}

async function pageSpeed(u, key, ms = 17000) {
  const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?strategy=mobile&category=performance&url=${encodeURIComponent(u)}&key=${encodeURIComponent(key)}`;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), Math.max(1000, ms));
  try {
    const r = await fetch(api, { signal: ctl.signal });
    if (!r.ok) return null;
    const j = await r.json();
    const s = j?.lighthouseResult?.categories?.performance?.score;
    return typeof s === "number" ? Math.round(s * 100) : null;
  } catch { return null; } finally { clearTimeout(t); }
}


// ---------- website checks (the same real checks as before; weights are relative) ----------
async function websiteChecks(page) {
  const html = page.text, lower = html.toLowerCase(), text = strip(html), final = page.url;
  const checks = [];
  const add = (id, label, weight, pass, detail, partial) => checks.push({ id, label, weight, pass, partial: partial || 0, detail });
  add("https", "Secure (https lock)", 10, final.protocol === "https:", final.protocol === "https:" ? "Your site uses https, so browsers show the lock." : "Your site isn't secure (no https). Browsers warn people away.");
  const vp = metaByName(html, "viewport");
  const mobile = !!vp && /width\s*=\s*device-width/i.test(vp);
  add("mobile", "Set up for phones", 12, mobile, mobile ? "Your page tells phones to show it at phone size." : "Your page isn't set up for phones. On a phone it may show tiny and need zooming.");
  const tel = /href\s*=\s*["']tel:/i.test(html);
  add("tel", "Tap-to-call phone number", 10, tel, tel ? "People can tap your number to call you." : "No tap-to-call link found. On a phone, people have to copy your number by hand.");
  const phone = /(\(\d{3}\)\s?|\b\d{3}[-.\s])\d{3}[-.\s]\d{4}\b/.test(text);
  add("phone", "Phone number on the page", 6, phone, phone ? "Your phone number shows on the page." : "We couldn't find a phone number on the page.");
  const title = (metaContent(html, /<title[^>]*>([\s\S]*?)<\/title>/i) || "").replace(/\s+/g, " ");
  const titleOk = title.length >= 10 && title.length <= 70;
  add("title", "Page title for Google", 8, titleOk, !title ? "Your page has no title. That's the blue link people click on Google." : titleOk ? `Title: "${title.slice(0, 70)}"` : `Your title is ${title.length < 10 ? "too short" : "too long"} (${title.length} characters). Aim for 10 to 70, with your trade and town.`, title ? 0.5 : 0);
  const desc = metaByName(html, "description");
  const descOk = !!desc && desc.length >= 50 && desc.length <= 170;
  add("desc", "Description for Google", 8, descOk, !desc ? "No description. Google may pick random text from your page to show under your link." : descOk ? "You have a good description for Google." : `Your description is ${desc.length < 50 ? "too short" : "too long"} (${desc.length} characters). Aim for 50 to 170.`, desc ? 0.5 : 0);
  const h1s = (html.match(/<h1\b/gi) || []).length;
  add("h1", "One main heading", 6, h1s === 1, h1s === 1 ? "Your page has one clear main heading." : h1s === 0 ? "No main heading (H1). Google uses it to understand what the page is about." : `Your page has ${h1s} main headings. One is best.`, h1s > 1 ? 0.5 : 0);
  const ld = (html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []).join(" ");
  const biz = /"@type"\s*:\s*\[?\s*"(LocalBusiness|Organization|ProfessionalService|HomeAndConstructionBusiness|Plumber|Electrician|HVACBusiness|RoofingContractor|GeneralContractor|HousePainter|Locksmith|MovingCompany|AutoRepair|[A-Za-z]+Contractor|[A-Za-z]+Business|[A-Za-z]+Service)"/i.test(ld);
  add("schema", "Business info for Google", 8, biz, biz ? "Your page has business info Google can read (name, type, area)." : "No business info for Google found (called \"schema\"). It helps Google show your name, hours and area.");
  const robotsMeta = metaByName(html, "robots") || "";
  const xr = page.res.headers.get("x-robots-tag") || "";
  const noindex = /noindex/i.test(robotsMeta) || /noindex/i.test(xr);
  add("index", "Google is allowed to show it", 12, !noindex, noindex ? "Your page tells Google NOT to show it. That keeps you out of search results." : "Google is allowed to show this page.");
  const fb = page.firstByte;
  add("speed", "Answers fast", 8, fb < 1200, `Your site started answering in ${(fb / 1000).toFixed(1)} seconds${fb < 1200 ? ". Good." : fb < 2500 ? ". A bit slow." : ". Slow. People leave slow sites."}`, fb < 2500 ? 0.5 : 0);
  const reach = /<form\b/i.test(html) || /href\s*=\s*["'](sms:|mailto:)/i.test(html) || /leadconnectorhq|chat-widget|tawk\.to|intercom|livechat/i.test(lower);
  add("reach", "A way to reach you besides calling", 6, reach, reach ? "People can reach you without calling (form, text, email or chat)." : "No form, text or email link found. Some people won't call.");
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  if (imgs.length) {
    const withAlt = imgs.filter((t) => /\balt\s*=\s*["'][^"']+["']/i.test(t)).length;
    const pct = Math.round((withAlt / imgs.length) * 100);
    add("alt", "Photos described for Google", 4, pct >= 80, `${withAlt} of ${imgs.length} photos have a description (${pct}%).`, pct >= 40 ? 0.5 : 0);
  }
  const og = !!metaByName(html, "og:title") && !!metaByName(html, "og:image");
  add("og", "Looks good when shared", 4, og, og ? "When someone shares your link, it shows a picture and title." : "When someone shares your link on Facebook or by text, there's no picture or title set.");
  const origin = new URL(final.origin);
  const [robots, sitemap] = await Promise.all([exists(new URL("/robots.txt", origin), 3000), exists(new URL("/sitemap.xml", origin), 3000)]);
  const smOk = (!!sitemap && /<(urlset|sitemapindex)\b/i.test(sitemap)) || (!!robots && /sitemap:/i.test(robots));
  add("sitemap", "Page list for Google (sitemap)", 4, smOk, smOk ? "You have a sitemap, so Google can find all your pages." : "No sitemap found. It helps Google find every page.");
  return checks;
}

// social pages linked from the website
const SOCIAL = [["facebook.com", "Facebook"], ["instagram.com", "Instagram"], ["youtube.com", "YouTube"], ["tiktok.com", "TikTok"], ["linkedin.com", "LinkedIn"], ["nextdoor.com", "Nextdoor"], ["yelp.com", "Yelp"], ["x.com", "X"], ["twitter.com", "X"]];
function socialLinks(html) {
  const hrefs = (html.match(/href\s*=\s*["']https?:\/\/[^"']+["']/gi) || []).map((h) => h.toLowerCase());
  const found = new Set();
  for (const h of hrefs) for (const [dom, name] of SOCIAL) {
    if (new RegExp(`//(www\\.|m\\.|[a-z]+\\.)?${dom.replace(".", "\\.")}/[^"'/?#]+`).test(h) && !/sharer|share\?|intent\/tweet|\/plugins\//.test(h)) found.add(name);
  }
  return [...found];
}

// ---------- Google: Places API (New) ----------
const PLACES = "https://places.googleapis.com/v1/places:searchText";
// Fields chosen on purpose: rating/userRatingCount/website/phone/hours are "Enterprise" fields (1,000 free a month).
const F_BIZ = "places.id,places.displayName,places.location,places.addressComponents,places.primaryType,places.primaryTypeDisplayName,places.types,places.businessStatus,places.googleMapsUri,places.photos,places.rating,places.userRatingCount,places.websiteUri,places.nationalPhoneNumber,places.regularOpeningHours";
const F_RANK = "places.id,places.displayName,places.rating,places.userRatingCount";
async function placesSearch(key, body, mask, ms = 5000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(PLACES, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": mask }, body: JSON.stringify(body) });
    if (r.status === 429) return { busy: true };
    if (!r.ok) return { fail: r.status };
    const j = await r.json(); return { places: j.places || [] };
  } catch { return { fail: "timeout" }; } finally { clearTimeout(t); }
}

// A Google Maps link: follow short links (Google hosts only) and read the place name + map spot out of it
const GHOSTS = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.com|g\.co)$/i;
async function readMapsLink(raw) {
  let u; try { u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw); } catch { return null; }
  for (let i = 0; i < 4 && GHOSTS.test(u.hostname) && !/\/maps\/place\//.test(u.pathname) && !u.searchParams.get("q"); i++) {
    try {
      const r = await fetch(u, { redirect: "manual", headers: { "user-agent": UA } });
      const loc = r.headers.get("location"); if (!loc) break;
      const n = new URL(loc, u); if (!GHOSTS.test(n.hostname)) break; u = n;
    } catch { break; }
  }
  if (!GHOSTS.test(u.hostname)) return null;
  const m = u.pathname.match(/\/maps\/place\/([^/]+)/);
  const name = m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : u.searchParams.get("q");
  const at = (u.pathname + u.search).match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || (u.pathname + u.search).match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (!name) return null;
  return { name: name.trim(), lat: at ? +at[1] : null, lng: at ? +at[2] : null };
}

const cityOf = (p) => { const c = (p.addressComponents || []).find((a) => (a.types || []).includes("locality")) || (p.addressComponents || []).find((a) => (a.types || []).includes("administrative_area_level_2")); return c ? c.longText : ""; };
const typeOf = (p) => {
  const t = p.primaryTypeDisplayName?.text;
  if (t && !/^(service|business|store|point of interest|establishment)$/i.test(t)) return t;
  const k = (p.types || []).find((x) => !/^(point_of_interest|establishment|service|store)$/.test(x));
  return k ? k.replace(/_/g, " ") : "";
};


const DAILY_GOOGLE = 15;
// Take one of today's Google scans. Returns false when today's are used up, or if the counter can't be read
// (fails closed, so a problem here can never run up a Google bill).
async function takeGoogleScan() {
  try {
    const store = getStore({ name: "seo-scan-limit", consistency: "strong" });
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
    const n = Number((await store.get(day)) || 0);
    if (n >= DAILY_GOOGLE) return false;
    await store.set(day, String(n + 1));
    return true;
  } catch (e) { console.warn("scan limit store:", e?.message); return false; }
}

// ---------- scoring ----------
// Sections and their points. A section that couldn't be checked is left out and the score is worked out from the rest.
const SECTIONS = [["google", "Google profile & reviews", 30], ["rank", "Google Maps ranking", 20], ["site", "Your website", 30], ["speed", "Website speed on phones", 10], ["social", "Social pages", 10]];

function section(id, checks) {
  const [, label, max] = SECTIONS.find((s) => s[0] === id);
  const W = checks.reduce((a, c) => a + c.weight, 0) || 1;
  const out = checks.map((c) => {
    const w = (c.weight / W) * max; const got = c.pass ? w : w * (c.partial || 0);
    return { id: c.id, label: c.label, pass: c.pass, half: !c.pass && (c.partial || 0) > 0, detail: c.detail, pts: Math.round(got * 10) / 10, of: Math.round(w * 10) / 10, lost: w - got };
  });
  return { id, label, max, got: Math.round(out.reduce((a, c) => a + c.pts, 0)), checks: out };
}

export default async (req) => {
  const PK = process.env.PLACES_KEY || process.env.GOOGLE_KEY || "";
  const SK = process.env.PSI_KEY || process.env.GOOGLE_KEY || "";
  if (req.method === "GET") return json({ google: !!PK });
  const DEADLINE = Date.now() + 26500;            // Netlify stops a function at 30 s
  let psiEarly = null;
  const startPsi = (raw) => SK ? (async () => { const s0 = await safeUrl(/^https?:\/\//i.test(raw) ? raw : "https://" + raw); return s0 ? pageSpeed(s0.href, SK, DEADLINE - Date.now()) : null; })() : null;
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  let body; try { body = await req.json(); } catch { body = {}; }
  const name = String(body.name || "").trim().slice(0, 120);
  const city = String(body.city || "").trim().slice(0, 80);
  const maps = String(body.maps || "").trim().slice(0, 600);
  let site = String(body.url || "").trim().slice(0, 300);
  if (!name && !maps && !site) return json({ error: "Type your business name and city." }, 400);

  const sections = []; const notes = [];
  let biz = null, top3 = null, rankInfo = null;

  // 1. find the business on Google
  const googleOk = PK && (name || maps) ? await takeGoogleScan() : false;
  if (PK && (name || maps) && !googleOk) {
    if (!site) return json({ ok: false, error: "Today's free Google lookups are used up. Add your website to scan it now, or try again tomorrow for the full scan." });
    notes.push("Today's free Google lookups are used up, so this score is from your website only. Try again tomorrow for the full scan.");
  }
  if (googleOk) {
    let q = null, bias = null;
    if (maps) {
      const m = await readMapsLink(maps);
      if (!m) return json({ error: "We couldn't read that Google Maps link. Type your business name and city instead." }, 400);
      q = m.name; if (m.lat != null) bias = { circle: { center: { latitude: m.lat, longitude: m.lng }, radius: 3000 } };
    } else q = city ? `${name}, ${city}` : name;
    const r = await placesSearch(PK, { textQuery: q, pageSize: 5, ...(bias ? { locationBias: bias } : {}) }, F_BIZ);
    if (r.busy || r.fail) notes.push("The Google part of the scan is busy right now, so this score is from your website only. Try again tomorrow for the full scan.");
    else {
      biz = r.places[0] || null;
      if (!biz) {
        sections.push(section("google", [{ id: "g_found", label: "Shows up on Google", weight: 1, pass: false, detail: `We searched Google for "${q}" and found no business profile. Without one, you don't show on Google Maps at all.` }]));
        sections.push(section("rank", [{ id: "rank", label: "Ranking on Google Maps", weight: 1, pass: false, detail: "Not on Google Maps, so you can't rank there yet." }]));
      }
    }
  } else if (!PK && !site) return json({ error: "Type your website address to scan it." }, 400);

  if (biz) {
    if (!site && biz.websiteUri) site = biz.websiteUri;
    if (site) psiEarly = startPsi(site);           // Google's speed test is the slow part: start it first
    const bcity = city || cityOf(biz); const trade = typeOf(biz);
    // 2. ranking vs the top 3, run alongside the website checks
    const rankP = trade && bcity ? placesSearch(PK, { textQuery: `${trade} in ${bcity}`, pageSize: 20, ...(biz.location ? { locationBias: { circle: { center: biz.location, radius: 25000 } } } : {}) }, F_RANK) : Promise.resolve(null);
    const rating = biz.rating, count = biz.userRatingCount || 0;
    const rk = await rankP;
    const g = [];
    g.push({ id: "g_found", label: "Shows up on Google", weight: 6, pass: biz.businessStatus !== "CLOSED_PERMANENTLY", detail: biz.businessStatus === "CLOSED_PERMANENTLY" ? "Google shows your business as closed for good. Customers will skip you." : biz.businessStatus === "CLOSED_TEMPORARILY" ? "Found, but Google shows you as temporarily closed." : `Found your Google profile: ${biz.displayName?.text || "your business"}.` });
    g.push({ id: "g_rating", label: "Star rating", weight: 8, pass: rating >= 4.5, partial: rating >= 4.0 ? 0.5 : 0, detail: rating ? `You have ${rating.toFixed(1)} stars.${rating >= 4.5 ? " Great." : " Aim for 4.5 stars or more."}` : "No star rating yet. Reviews are one of the first things people look at." });
    if (rk && rk.places && rk.places.length) {
      const others = rk.places.filter((p) => p.id !== biz.id).slice(0, 3);
      const avg = others.length ? Math.round(others.reduce((a, p) => a + (p.userRatingCount || 0), 0) / others.length) : 0;
      top3 = rk.places.slice(0, 3).map((p) => ({ name: p.displayName?.text || "", rating: p.rating || null, reviews: p.userRatingCount || 0, you: p.id === biz.id }));
      g.push({ id: "g_reviews", label: "Number of reviews vs. the top 3", weight: 8, pass: count >= avg, partial: count >= avg / 2 ? 0.5 : 0, detail: `You have ${count} review${count === 1 ? "" : "s"}. The top businesses for "${trade} in ${bcity}" have about ${avg} on average.` });
      const pos = rk.places.findIndex((p) => p.id === biz.id) + 1;
      rankInfo = { query: `${trade} in ${bcity}`, pos };
      sections.push(section("rank", [{ id: "rank", label: `Ranking for "${trade} in ${bcity}"`, weight: 1, pass: pos >= 1 && pos <= 3, partial: pos >= 4 && pos <= 10 ? 0.5 : 0, detail: pos ? `You're #${pos} in Google's results for "${trade} in ${bcity}".${pos <= 3 ? " That's the top 3, which show first on the map." : " The top 3 show first on the map."}` : `You're not in the top 20 on Google for "${trade} in ${bcity}". The top 3 show first on the map.` }]));
    } else {
      g.push({ id: "g_reviews", label: "Number of reviews", weight: 8, pass: count >= 25, partial: count >= 10 ? 0.5 : 0, detail: `You have ${count} review${count === 1 ? "" : "s"} on Google.` });
      notes.push("We couldn't check your Maps ranking this time, so it isn't counted.");
    }
    g.push({ id: "g_hours", label: "Hours on your profile", weight: 2, pass: !!biz.regularOpeningHours, detail: biz.regularOpeningHours ? "Your hours are listed." : "No hours listed. Without them, people can't tell if you're open." });
    g.push({ id: "g_phone", label: "Phone number on your profile", weight: 2, pass: !!biz.nationalPhoneNumber, detail: biz.nationalPhoneNumber ? "Your phone number is listed." : "No phone number on your Google profile." });
    g.push({ id: "g_site", label: "Website on your profile", weight: 2, pass: !!biz.websiteUri, detail: biz.websiteUri ? "Your profile links to your website." : "Your Google profile has no website link." });
    const ph = (biz.photos || []).length;
    g.push({ id: "g_photos", label: "Photos on your profile", weight: 2, pass: ph >= 10, partial: ph >= 3 ? 0.5 : 0, detail: ph >= 10 ? "You have plenty of photos." : ph ? `Only ${ph} photo${ph === 1 ? "" : "s"}. Photos of real jobs help people choose you.` : "No photos. Photos of real jobs help people choose you." });
    sections.unshift(section("google", g));
  }

  // 3. the website, its phone speed and its social links
  let host = null, finalUrl = null;
  if (site) {
    if (!/^https?:\/\//i.test(site)) site = "https://" + site;
    const start = await safeUrl(site);
    if (!start) return json({ error: "That doesn't look like a website address we can check. Try something like yourbusiness.com" }, 400);
    const psiP = psiEarly || (SK ? pageSpeed(start.href, SK, DEADLINE - Date.now()) : Promise.resolve(null));
    let page;
    try { page = await getPage(start, 9000); }
    catch { try { const h = new URL(start.href); h.protocol = "http:"; page = await getPage(h, 7000); } catch { page = null; } }
    host = start.hostname;
    if (!page || page.res.status >= 400) {
      sections.push(section("site", [{ id: "site_up", label: "Website loads", weight: 1, pass: false, detail: page ? `Your website answered with an error (code ${page.res.status}). Customers may see that too.` : "We couldn't load your website. It may be down or very slow." }]));
    } else {
      finalUrl = page.url.href; host = page.url.hostname;
      sections.push(section("site", await websiteChecks(page)));
      const soc = socialLinks(page.text);
      sections.push(section("social", [{ id: "social", label: "Social pages linked from your site", weight: 1, pass: soc.length >= 2, partial: soc.length === 1 ? 0.5 : 0, detail: soc.length ? `Your site links to ${soc.join(", ")}.` : "Your site doesn't link to any social pages (like Facebook or Instagram)." }]));
    }
    const psi = await psiP;
    if (psi != null) sections.push(section("speed", [{ id: "psi", label: "Google's phone speed score", weight: 1, pass: psi >= 70, partial: psi >= 40 ? 0.5 : 0, detail: `Google scores your site ${psi} out of 100 for speed on phones.${psi >= 70 ? " Good." : " A slow site can lose people before they call."}` }]));
    else if (SK) notes.push("Google's speed test didn't finish in time, so speed isn't counted.");
  } else if (biz) {
    sections.push(section("site", [{ id: "site_none", label: "Has a website", weight: 1, pass: false, detail: "We couldn't find a website for your business. People often check a website before they call." }]));
  }

  if (!sections.length) return json({ ok: false, error: "We couldn't run the scan. Check the name and city, or add your website." });
  sections.sort((a, b) => SECTIONS.findIndex((s) => s[0] === a.id) - SECTIONS.findIndex((s) => s[0] === b.id));
  const max = sections.reduce((a, s) => a + s.max, 0);
  const got = sections.reduce((a, s) => a + s.checks.reduce((x, c) => x + (c.of - c.lost), 0), 0);
  const score = Math.round((got / max) * 100);
  const fixes = sections.flatMap((s) => s.checks).filter((c) => !c.pass).sort((a, b) => b.lost - a.lost).slice(0, 3).map((c) => c.id);
  for (const s of sections) for (const c of s.checks) delete c.lost;
  return json({
    ok: true, score, sections, fixes, notes, top3, rank: rankInfo,
    name: biz?.displayName?.text || name || host, site: host, url: finalUrl, maps: biz?.googleMapsUri || null,
    checked: sections.map((s) => s.label), at: new Date().toISOString(),
  });
};
