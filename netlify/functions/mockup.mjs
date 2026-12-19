// Instant sample websites: ardeonsystems.com/mockup/<slug> (home) and /mockup/<slug>/<service>.
// Built with /builder (Chris only). We keep only the place ID; the page asks Google fresh each visit
// (Google's rules), at most LIMITS.view times a day. Pages are noindex and say they're a sample.
import { store, take, google, toShop, DETAIL_FIELDS } from "../lib/mockup-google.mjs";
import { render } from "../lib/mockup-render.mjs";
import { trade } from "../lib/mockup-trades.mjs";

export const config = { path: ["/mockup/:slug", "/mockup/:slug/:page"] };

const page = (html, status = 200) => new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
const msg = (title, text, status = 200) => page(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d10;color:#eef1f4;font:17px/1.5 system-ui,sans-serif;text-align:center;padding:24px"><div><h1 style="font-size:26px">${title}</h1><p style="color:#a9b0ba">${text}</p></div></body>`, status);

export default async (req, context) => {
  const slug = String(context.params.slug || ""), pg = String(context.params.page || "");
  if (!/^[a-z0-9-]{1,70}$/.test(slug) || (pg && !/^[a-z0-9-]{1,40}$/.test(pg))) return msg("Not found", "This sample doesn't exist.", 404);
  let st; try { st = await store(); } catch { return msg("Not available", "Please try again in a minute.", 503); }
  const rec = await st.get("site/" + slug, { type: "json" }).catch(() => null);
  if (!rec || !rec.placeId) return msg("Not found", "This sample doesn't exist or was taken down.", 404);
  if (!(await take(st, "view"))) return msg("Back soon", "This sample is resting for today. Please check back tomorrow.", 503);
  const p = await google("places/" + encodeURIComponent(rec.placeId), { mask: DETAIL_FIELDS });
  if (!p) return msg("Back soon", "This sample couldn't load right now. Please try again in a minute.", 503);
  const d = toShop(p, rec);
  if (pg && !trade(d.trade).services.some((x) => x[0] === pg)) return msg("Not found", "That page doesn't exist.", 404);
  return page(render(d, pg));
};
