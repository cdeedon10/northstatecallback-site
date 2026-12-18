// Photos for sample websites: /mockup-img?n=places/<id>/photos/<ref>&w=800
// Asks Google for a short-lived photo link and sends the browser there (Google's rules: no storing photos).
// At most LIMITS.photo a day (fails closed: a gray box shows instead).
import { store, take, google } from "../lib/mockup-google.mjs";

export const config = { path: "/mockup-img" };

export default async (req) => {
  const u = new URL(req.url);
  const n = String(u.searchParams.get("n") || "");
  const w = Math.min(1600, Math.max(200, parseInt(u.searchParams.get("w"), 10) || 800));
  if (!/^places\/[\w-]{10,300}\/photos\/[\w-]{10,1000}$/.test(n)) return new Response("bad", { status: 400 });
  let st; try { st = await store(); } catch { return new Response("busy", { status: 503 }); }
  if (!(await take(st, "photo"))) return new Response("busy", { status: 503 });
  const r = await google(n + "/media?maxWidthPx=" + w + "&skipHttpRedirect=true");
  if (!r || !/^https:\/\//.test(r.photoUri || "")) return new Response("no photo", { status: 502 });
  return new Response(null, { status: 302, headers: { location: r.photoUri, "cache-control": "private, max-age=600", "x-robots-tag": "noindex" } });
};
