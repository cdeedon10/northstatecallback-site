// Private website drafts: the finished draft files live in Netlify Blobs (store "drafts", never the public repo) and are served at
//   https://ardeonsystems.com/d/<token>/<page>      token = 32 random hex letters (128 bits), made by the server, one per client draft.
// So a client can look at the draft BEFORE it is put into HighLevel (that takes over an hour of clicking per site).
// Safety, because the pages are served from ardeonsystems.com where /owner keeps its key in the browser:
//   * Content-Security-Policy "sandbox" WITHOUT allow-same-origin: the draft gets an empty origin, so its code cannot read localStorage,
//     cookies or call our APIs as us. connect-src 'none' and form-action 'none': a draft cannot send anything anywhere.
//   * noindex + no-store + no-referrer on every response. Only an https page that knows the token can load it. The token is never listed.
//   * Uploading, listing and deleting need the secret DRAFT_KEY (Netlify env, header x-draft-key); viewing needs only the token.
// Pure handlers: deps = { store (Netlify Blobs or a fake with get/set/delete/list), key (the secret) }.
import { timingSafeEqual, randomBytes } from "node:crypto";

export const TOKEN = /^[a-f0-9]{32}$/;
export const MAX_FILE = 5 * 1024 * 1024;          // Netlify functions answer up to ~6 MB: bigger pictures must be shrunk first
export const MAX_FILES = 80;
const TYPES = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif", ico: "image/x-icon", woff2: "font/woff2", woff: "font/woff", txt: "text/plain; charset=utf-8", xml: "application/xml", mp4: "video/mp4", webm: "video/webm", pdf: "application/pdf" };
export const typeOf = (p) => TYPES[(p.split(".").pop() || "").toLowerCase()] || "";

const CSP = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; media-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
export const VIEW_HEADERS = { "Content-Security-Policy": CSP, "X-Robots-Tag": "noindex, nofollow, noarchive", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY" };

// A path inside a draft: letters, digits . _ - and / only, no "." / ".." parts, no leading slash.
export function cleanPath(p) {
  const s = String(p == null ? "" : p).replace(/^\/+/, "");
  if (!s || s.length > 200 || !/^[A-Za-z0-9._\-\/]+$/.test(s)) return "";
  const parts = s.split("/");
  if (parts.some((x) => !x || x === "." || x === "..")) return "";
  return s;
}
export function keyOk(secret, given) {
  const a = Buffer.from(String(secret || "")), b = Buffer.from(String(given || ""));
  return a.length >= 24 && a.length === b.length && timingSafeEqual(a, b);   // a short or missing secret = uploads off
}
export const newToken = () => randomBytes(16).toString("hex");

const BANNER = '<div id="ard-prev" role="status" style="background:#111827;color:#fff;font:600 15px/1.35 system-ui,Arial,sans-serif;padding:10px 14px;text-align:center">This is a preview of your new website. Forms and send buttons are turned off here, so nothing you type is sent.</div>';
const GUARD = '<script>document.addEventListener("submit",function(e){e.preventDefault();var m=document.getElementById("ard-prev");if(m){m.textContent="Preview only: nothing was sent. This form works on your live website.";m.scrollIntoView()}},true)</script>';
export function dress(html) {
  const i = html.search(/<body[^>]*>/i);
  if (i < 0) return BANNER + GUARD + html;
  const end = i + html.slice(i).match(/<body[^>]*>/i)[0].length;
  return html.slice(0, end) + BANNER + GUARD + html.slice(end);
}

const text = (status, body, extra = {}) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", ...extra } });

// GET /d/<token>/<path>  -> the file, or 404 (same answer for a wrong token and a missing page).
export async function view(pathname, deps) {
  const m = pathname.match(/^\/d\/([a-f0-9]{32})(\/.*)?$/);
  if (!m) return text(404, "Not found");
  const token = m[1];
  if (m[2] === undefined) return new Response(null, { status: 301, headers: { Location: "/d/" + token + "/", "Cache-Control": "no-store" } });
  let rel = m[2].replace(/^\/+/, "");
  if (rel === "" || rel.endsWith("/")) rel += "index.html";
  rel = cleanPath(rel);
  if (!rel) return text(404, "Not found");
  const meta = await deps.store.get(token + "/.meta", { type: "json" }).catch(() => null);
  if (!meta) return text(404, "Not found");
  const type = typeOf(rel);
  let data = type ? await deps.store.get(token + "/f/" + rel, { type: "arrayBuffer" }).catch(() => null) : null;
  if (!data && !rel.includes(".")) data = await deps.store.get(token + "/f/" + rel + "/index.html", { type: "arrayBuffer" }).catch(() => null), rel += "/index.html";
  if (!data) return text(404, "Not found");
  const t = typeOf(rel);
  const body = t.startsWith("text/html") ? dress(Buffer.from(data).toString("utf8")) : data;
  return new Response(body, { status: 200, headers: { "Content-Type": t, ...VIEW_HEADERS } });
}

// /api/draft: the upload side. Needs the secret.  deps.url = the request URL, deps.method, deps.body (ArrayBuffer for PUT), deps.keyHeader.
//   POST ?action=new {label}         -> { token }
//   PUT  ?token=&path=  (raw bytes)  -> { ok, path, bytes }
//   GET  ?action=list                -> [{ token, label, created, files }]
//   DELETE ?token=                   -> { ok, removed }
export async function admin(url, method, keyHeader, body, deps) {
  if (!keyOk(deps.key, keyHeader)) return Response.json({ error: "no" }, { status: deps.key ? 401 : 503, headers: { "Cache-Control": "no-store" } });
  const q = url.searchParams, J = (o, s = 200) => Response.json(o, { status: s, headers: { "Cache-Control": "no-store" } });
  const token = q.get("token") || "";
  if (method === "POST" && q.get("action") === "new") {
    let b = {}; try { b = JSON.parse(Buffer.from(body || new ArrayBuffer(0)).toString("utf8") || "{}"); } catch {}
    const t = newToken();
    await deps.store.setJSON(t + "/.meta", { created: new Date().toISOString(), label: String(b.label || "").slice(0, 80) });
    return J({ token: t, url: "https://ardeonsystems.com/d/" + t + "/" });
  }
  if (method === "PUT") {
    if (!TOKEN.test(token) || !(await deps.store.get(token + "/.meta", { type: "json" }).catch(() => null))) return J({ error: "bad token" }, 404);
    const path = cleanPath(q.get("path"));
    if (!path || !typeOf(path)) return J({ error: "bad path or type" }, 400);
    const bytes = body ? body.byteLength : 0;
    if (!bytes || bytes > MAX_FILE) return J({ error: "empty or over " + MAX_FILE + " bytes" }, 413);
    const have = ((await deps.store.list({ prefix: token + "/f/" })).blobs || []).length;
    if (have >= MAX_FILES && !(await deps.store.get(token + "/f/" + path, { type: "arrayBuffer" }).catch(() => null))) return J({ error: "too many files" }, 413);
    await deps.store.set(token + "/f/" + path, body);
    return J({ ok: true, path, bytes });
  }
  if (method === "GET" && q.get("action") === "list") {
    const all = ((await deps.store.list()).blobs || []).map((b) => b.key), out = [];
    for (const k of all.filter((x) => x.endsWith("/.meta"))) {
      const t = k.slice(0, -6), meta = await deps.store.get(k, { type: "json" }).catch(() => null);
      out.push({ token: t, label: meta && meta.label, created: meta && meta.created, files: all.filter((x) => x.startsWith(t + "/f/")).length });
    }
    return J(out);
  }
  if (method === "DELETE") {
    if (!TOKEN.test(token)) return J({ error: "bad token" }, 400);
    const keys = ((await deps.store.list({ prefix: token + "/" })).blobs || []).map((b) => b.key);
    for (const k of keys) await deps.store.delete(k);
    return J({ ok: true, removed: keys.length });
  }
  return J({ error: "bad" }, 400);
}
