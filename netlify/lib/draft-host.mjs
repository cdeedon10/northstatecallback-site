// Private website drafts: the finished draft files live in Netlify Blobs (store "drafts", never the public repo) and are served at
//   https://ardeonsystems.com/d/<token>/<page>      token = 32 random hex letters (128 bits), made by the server, one per client draft.
// So a client can look at the draft BEFORE it is put into HighLevel (that takes over an hour of clicking per site).
// Safety, because the pages are served from ardeonsystems.com where /owner keeps its key in the browser:
//   * Content-Security-Policy "sandbox" WITHOUT allow-same-origin: the draft gets an empty origin, so its code cannot read localStorage,
//     cookies or call our APIs as us. connect-src 'none' and form-action 'none': a draft cannot send anything anywhere.
//   * noindex + no-store + no-referrer on every response. Only an https page that knows the token can load it. The token is never listed.
//   * Uploading, listing and deleting need a one-time code that only someone who can READ the client's HighLevel contact can get (see admin below);
//     viewing needs only the token. There is no hand-set key.
// Pure handlers: deps = { store (Netlify Blobs or a fake with get/set/delete/list), ghl: {contact(id), addNote(id, body) -> noteId, delNote(id, noteId)}, now }.
import { timingSafeEqual, randomBytes, createHash } from "node:crypto";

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
const sha = (x) => createHash("sha256").update(String(x)).digest("hex");
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const ID = /^[A-Za-z0-9]{6,40}$/;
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

// ---- Upload side: /api/draft ----
// No stored secret. Proof = being able to READ a private note on the client's HighLevel contact:
//   1. POST ?action=challenge {c}   the SITE makes a random one-time code, saves only its hash, and writes the code as a note on that client's contact.
//   2. Whoever can read that contact (our HighLevel connector) reads the note and sends POST ?action=redeem {c, code}.
//   3. A good code (right client, once, within 10 minutes) returns a session (header x-draft-session, 60 minutes, that one client only) and the note is deleted.
// Nothing a stranger or client can send ever becomes a code: the code is made by the server, and nobody else can read it.
// Session actions: POST ?action=new {label} | PUT ?token=&path= (raw bytes) | GET ?action=list | DELETE ?token= : each only on that client's own drafts.
export const CODE_MS = 10 * 60 * 1000, SESSION_MS = 60 * 60 * 1000, CHALLENGE_GAP_MS = 60 * 1000, CHALLENGES_PER_HOUR = 20;
const J = (o, s = 200) => Response.json(o, { status: s, headers: { "Cache-Control": "no-store" } });
const now = (deps) => (deps.now ? deps.now() : new Date()).getTime();

export async function challenge(c, deps) {
  c = String(c || "");
  if (!ID.test(c)) return J({ ok: true }, 202);                       // same answer for anything: no probing
  const t = now(deps), rate = (await deps.store.get("auth/rate", { type: "json" }).catch(() => null)) || { hour: 0, n: 0 };
  const hour = Math.floor(t / 3600000);
  if (rate.hour !== hour) { rate.hour = hour; rate.n = 0; }
  const prev = await deps.store.get("auth/code-" + c, { type: "json" }).catch(() => null);
  if (rate.n >= CHALLENGES_PER_HOUR || (prev && t - prev.at < CHALLENGE_GAP_MS)) return J({ ok: true }, 202);
  const contact = await deps.ghl.contact(c).catch(() => null);
  if (!contact || !(contact.tags || []).includes("client")) return J({ ok: true }, 202);
  rate.n++; await deps.store.setJSON("auth/rate", rate);
  if (prev && prev.noteId) await deps.ghl.delNote(c, prev.noteId).catch(() => {});
  const code = randomBytes(16).toString("hex");
  const noteId = await deps.ghl.addNote(c, "Draft upload code (one use, good for 10 minutes, do not share): " + code);
  await deps.store.setJSON("auth/code-" + c, { hash: sha(code), at: t, exp: t + CODE_MS, noteId: noteId || "" });
  return J({ ok: true }, 202);
}

export async function redeem(c, code, deps) {
  c = String(c || ""); code = String(code || "");
  const bad = () => J({ error: "no" }, 401);
  if (!ID.test(c) || !/^[a-f0-9]{32}$/.test(code)) return bad();
  const key = "auth/code-" + c, rec = await deps.store.get(key, { type: "json" }).catch(() => null);
  if (!rec || !rec.hash || now(deps) > rec.exp || !same(rec.hash, sha(code))) return bad();
  await deps.store.delete(key);                                       // one use: gone before anything else happens
  if (rec.noteId) await deps.ghl.delNote(c, rec.noteId).catch(() => {});
  const session = randomBytes(24).toString("hex");
  await deps.store.setJSON("auth/sess-" + sha(session), { c, exp: now(deps) + SESSION_MS });
  return J({ session, contact: c, expiresInMinutes: SESSION_MS / 60000 });
}

async function sessionOf(h, deps) {
  if (!/^[a-f0-9]{48}$/.test(String(h || ""))) return null;
  const r = await deps.store.get("auth/sess-" + sha(h), { type: "json" }).catch(() => null);
  return r && now(deps) <= r.exp ? r : null;
}

export async function admin(url, method, sessionHeader, body, deps) {
  const q = url.searchParams, action = q.get("action");
  if (method === "POST" && action === "challenge") { let b = {}; try { b = JSON.parse(Buffer.from(body || new ArrayBuffer(0)).toString("utf8") || "{}"); } catch {} return challenge(b.c, deps); }
  if (method === "POST" && action === "redeem") { let b = {}; try { b = JSON.parse(Buffer.from(body || new ArrayBuffer(0)).toString("utf8") || "{}"); } catch {} return redeem(b.c, b.code, deps); }
  const sess = await sessionOf(sessionHeader, deps);
  if (!sess) return J({ error: "no" }, 401);
  const token = q.get("token") || "";
  const mine = async (t) => TOKEN.test(t) && ((await deps.store.get(t + "/.meta", { type: "json" }).catch(() => null)) || {}).contact === sess.c;
  if (method === "POST" && action === "new") {
    let b = {}; try { b = JSON.parse(Buffer.from(body || new ArrayBuffer(0)).toString("utf8") || "{}"); } catch {}
    const t = newToken();
    await deps.store.setJSON(t + "/.meta", { created: new Date(now(deps)).toISOString(), label: String(b.label || "").slice(0, 80), contact: sess.c });
    return J({ token: t, url: "https://ardeonsystems.com/d/" + t + "/" });
  }
  if (method === "PUT") {
    if (!(await mine(token))) return J({ error: "bad token" }, 404);
    const path = cleanPath(q.get("path"));
    if (!path || !typeOf(path)) return J({ error: "bad path or type" }, 400);
    const bytes = body ? body.byteLength : 0;
    if (!bytes || bytes > MAX_FILE) return J({ error: "empty or over " + MAX_FILE + " bytes" }, 413);
    const have = ((await deps.store.list({ prefix: token + "/f/" })).blobs || []).length;
    if (have >= MAX_FILES && !(await deps.store.get(token + "/f/" + path, { type: "arrayBuffer" }).catch(() => null))) return J({ error: "too many files" }, 413);
    await deps.store.set(token + "/f/" + path, body);
    return J({ ok: true, path, bytes });
  }
  if (method === "GET" && action === "list") {
    const all = ((await deps.store.list()).blobs || []).map((b) => b.key), out = [];
    for (const k of all.filter((x) => x.endsWith("/.meta"))) {
      const t = k.slice(0, -6), meta = await deps.store.get(k, { type: "json" }).catch(() => null);
      if (meta && meta.contact === sess.c) out.push({ token: t, label: meta.label, created: meta.created, files: all.filter((x) => x.startsWith(t + "/f/")).length });
    }
    return J(out);
  }
  if (method === "DELETE") {
    if (!(await mine(token))) return J({ error: "bad token" }, 404);
    const keys = ((await deps.store.list({ prefix: token + "/" })).blobs || []).map((b) => b.key);
    for (const k of keys) await deps.store.delete(k);
    return J({ ok: true, removed: keys.length });
  }
  return J({ error: "bad" }, 400);
}
