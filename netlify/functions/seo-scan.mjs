// Free SEO scan for ardeonsystems.com/seo-scan.
// The visitor types their website. This loads that one page (like a browser would), runs real checks
// on it and gives a score out of 100 from those checks only. Nothing is made up: a check that can't
// run is left out of the score and shown as "couldn't check".
// Optional: if the PSI_KEY env var (a free Google PageSpeed Insights API key) is set in Netlify,
// Google's own phone speed score is added. No key = that check is skipped.
// Safety: only http/https on normal ports, no private or local addresses, every redirect re-checked,
// short timeouts, and at most 2 MB read.

import { lookup } from "node:dns/promises";
import net from "node:net";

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

async function pageSpeed(u, key) {
  const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?strategy=mobile&category=performance&url=${encodeURIComponent(u)}&key=${encodeURIComponent(key)}`;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(api, { signal: ctl.signal });
    if (!r.ok) return null;
    const j = await r.json();
    const s = j?.lighthouseResult?.categories?.performance?.score;
    return typeof s === "number" ? Math.round(s * 100) : null;
  } catch { return null; } finally { clearTimeout(t); }
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  let input = "";
  try { input = String((await req.json()).url || "").trim(); } catch { return json({ error: "Type your website address." }, 400); }
  if (!input || input.length > 300) return json({ error: "Type your website address." }, 400);
  if (!/^https?:\/\//i.test(input)) input = "https://" + input;
  const start = await safeUrl(input);
  if (!start) return json({ error: "That doesn't look like a website address we can check. Try something like yourbusiness.com" }, 400);

  let page;
  try { page = await getPage(start, 9000); }
  catch {
    // try plain http if https failed
    try { const h = new URL(start.href); h.protocol = "http:"; page = await getPage(h, 7000); } catch { page = null; }
  }
  if (!page || page.res.status >= 400) {
    return json({ ok: false, site: start.hostname, error: page ? `Your website answered with an error (code ${page.res.status}). Customers may see that too.` : "We couldn't load your website. It may be down, very slow, or blocking checks like this one." });
  }

  const html = page.text;
  const lower = html.toLowerCase();
  const text = strip(html);
  const final = page.url;
  const checks = [];
  const add = (id, label, weight, pass, detail, partial) => checks.push({ id, label, weight, pass, partial: partial || 0, detail });

  // 1. secure
  add("https", "Secure (https lock)", 10, final.protocol === "https:", final.protocol === "https:" ? "Your site uses https, so browsers show the lock." : "Your site isn't secure (no https). Browsers warn people away.");

  // 2. phones
  const vp = metaByName(html, "viewport");
  const mobile = !!vp && /width\s*=\s*device-width/i.test(vp);
  add("mobile", "Set up for phones", 12, mobile, mobile ? "Your page tells phones to show it at phone size." : "Your page isn't set up for phones. On a phone it may show tiny and need zooming.");

  // 3. tap to call
  const tel = /href\s*=\s*["']tel:/i.test(html);
  add("tel", "Tap-to-call phone number", 10, tel, tel ? "People can tap your number to call you." : "No tap-to-call link found. On a phone, people have to copy your number by hand.");

  // 4. phone number shown
  const phone = /(\(\d{3}\)\s?|\b\d{3}[-.\s])\d{3}[-.\s]\d{4}\b/.test(text);
  add("phone", "Phone number on the page", 6, phone, phone ? "Your phone number shows on the page." : "We couldn't find a phone number on the page.");

  // 5. title
  const title = (metaContent(html, /<title[^>]*>([\s\S]*?)<\/title>/i) || "").replace(/\s+/g, " ");
  const titleOk = title.length >= 10 && title.length <= 70;
  add("title", "Page title for Google", 8, titleOk, !title ? "Your page has no title. That's the blue link people click on Google." : titleOk ? `Title: "${title.slice(0, 70)}"` : `Your title is ${title.length < 10 ? "too short" : "too long"} (${title.length} characters). Aim for 10 to 70, with your trade and town.`, title ? 0.5 : 0);

  // 6. description
  const desc = metaByName(html, "description");
  const descOk = !!desc && desc.length >= 50 && desc.length <= 170;
  add("desc", "Description for Google", 8, descOk, !desc ? "No description. Google may pick random text from your page to show under your link." : descOk ? "You have a good description for Google." : `Your description is ${desc.length < 50 ? "too short" : "too long"} (${desc.length} characters). Aim for 50 to 170.`, desc ? 0.5 : 0);

  // 7. main heading
  const h1s = (html.match(/<h1\b/gi) || []).length;
  add("h1", "One main heading", 6, h1s === 1, h1s === 1 ? "Your page has one clear main heading." : h1s === 0 ? "No main heading (H1). Google uses it to understand what the page is about." : `Your page has ${h1s} main headings. One is best.`, h1s > 1 ? 0.5 : 0);

  // 8. local business info
  const ld = (html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []).join(" ");
  const biz = /"@type"\s*:\s*\[?\s*"(LocalBusiness|Organization|ProfessionalService|HomeAndConstructionBusiness|Plumber|Electrician|HVACBusiness|RoofingContractor|GeneralContractor|HousePainter|Locksmith|MovingCompany|AutoRepair|[A-Za-z]+Contractor|[A-Za-z]+Business|[A-Za-z]+Service)"/i.test(ld);
  add("schema", "Business info for Google", 8, biz, biz ? "Your page has business info Google can read (name, type, area)." : "No business info for Google found (called \"schema\"). It helps Google show your name, hours and area.");

  // 9. hidden from Google?
  const robotsMeta = metaByName(html, "robots") || "";
  const xr = page.res.headers.get("x-robots-tag") || "";
  const noindex = /noindex/i.test(robotsMeta) || /noindex/i.test(xr);
  add("index", "Google is allowed to show it", 12, !noindex, noindex ? "Your page tells Google NOT to show it. That keeps you out of search results." : "Google is allowed to show this page.");

  // 10. speed (server answer time)
  const fb = page.firstByte;
  add("speed", "Answers fast", 8, fb < 1200, `Your site started answering in ${(fb / 1000).toFixed(1)} seconds${fb < 1200 ? ". Good." : fb < 2500 ? ". A bit slow." : ". Slow. People leave slow sites."}`, fb < 2500 ? 0.5 : 0);

  // 11. a way to reach you besides calling
  const reach = /<form\b/i.test(html) || /href\s*=\s*["'](sms:|mailto:)/i.test(html) || /leadconnectorhq|chat-widget|tawk\.to|intercom|livechat/i.test(lower);
  add("reach", "A way to reach you besides calling", 6, reach, reach ? "People can reach you without calling (form, text, email or chat)." : "No form, text or email link found. Some people won't call.");

  // 12. image descriptions
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  if (imgs.length) {
    const withAlt = imgs.filter((t) => /\balt\s*=\s*["'][^"']+["']/i.test(t)).length;
    const pct = Math.round((withAlt / imgs.length) * 100);
    add("alt", "Photos described for Google", 4, pct >= 80, `${withAlt} of ${imgs.length} photos have a description (${pct}%).`, pct >= 40 ? 0.5 : 0);
  }

  // 13. share preview
  const og = !!metaByName(html, "og:title") && !!metaByName(html, "og:image");
  add("og", "Looks good when shared", 4, og, og ? "When someone shares your link, it shows a picture and title." : "When someone shares your link on Facebook or by text, there's no picture or title set.");

  // 14 + 15. sitemap / robots.txt (small, quick requests)
  const origin = new URL(final.origin);
  const [robots, sitemap] = await Promise.all([
    exists(new URL("/robots.txt", origin), 3000),
    exists(new URL("/sitemap.xml", origin), 3000),
  ]);
  const smOk = !!sitemap && /<(urlset|sitemapindex)\b/i.test(sitemap) || (!!robots && /sitemap:/i.test(robots));
  add("sitemap", "Page list for Google (sitemap)", 4, smOk, smOk ? "You have a sitemap, so Google can find all your pages." : "No sitemap found. It helps Google find every page.");

  // optional: Google's phone speed score
  let psi = null;
  if (process.env.PSI_KEY) {
    psi = await pageSpeed(final.href, process.env.PSI_KEY);
    if (psi != null) add("psi", "Google phone speed score", 10, psi >= 70, `Google scores your phone speed ${psi} out of 100.`, psi >= 40 ? 0.5 : 0);
  }

  let got = 0, max = 0;
  for (const c of checks) { max += c.weight; got += c.pass ? c.weight : c.weight * c.partial; }
  const score = Math.round((got / max) * 100);
  const fixes = checks.filter((c) => !c.pass).sort((a, b) => b.weight - a.weight).slice(0, 3).map((c) => c.id);
  return json({ ok: true, site: final.hostname, url: final.href, score, checks: checks.map(({ id, label, weight, pass, partial, detail }) => ({ id, label, weight, pass, half: !pass && partial > 0, detail })), fixes, pageSpeed: psi, at: new Date().toISOString() });
};
