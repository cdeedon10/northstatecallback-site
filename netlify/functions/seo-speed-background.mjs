// Phone speed part of the free SEO scan, run in the background.
// Google's PageSpeed test often takes 30-60 s on contractor sites, longer than a normal function may run,
// so the scan page shows everything else right away and this saves the speed score for the page to pick up
// (GET /api/seo-scan?speed=<id>). Google loads the site, not us, so no address checks beyond "is it a web address".
// Key: PSI_KEY (or GOOGLE_KEY) in Netlify env vars. Results are kept in Blobs store "seo-speed".
import { getStore } from "@netlify/blobs";

export default async (req) => {
  const SK = process.env.PSI_KEY || process.env.GOOGLE_KEY || "";
  let b; try { b = await req.json(); } catch { return; }
  const id = String(b.id || ""), raw = String(b.url || "").slice(0, 300);
  if (!/^[a-z0-9]{16,40}$/.test(id) || !SK) return;
  const store = getStore({ name: "seo-speed", consistency: "strong" });
  let u; try { u = new URL(raw); } catch { u = null; }
  if (!u || !/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) { await store.setJSON(id, { done: true, psi: null }); return; }
  let psi = null;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 85000);
  try {
    const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?strategy=mobile&category=performance&url=${encodeURIComponent(u.href)}&key=${encodeURIComponent(SK)}`;
    const r = await fetch(api, { signal: ctl.signal });
    if (r.ok) { const s = (await r.json())?.lighthouseResult?.categories?.performance?.score; if (typeof s === "number") psi = Math.round(s * 100); }
  } catch {} finally { clearTimeout(t); }
  await store.setJSON(id, { done: true, psi, at: Date.now() });
};
