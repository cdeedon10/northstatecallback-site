// /api/draft: upload / list / delete private website drafts. No stored key: a one-time code written as a note on the client's
// HighLevel contact is the proof (see ../lib/draft-host.mjs). Needs the same HighLevel token the other functions use.
import { openStore } from "../lib/welcome-done.mjs";
import { admin } from "../lib/draft-host.mjs";

export const config = { path: "/api/draft" };

const API = "https://services.leadconnectorhq.com";
const H = () => ({ Authorization: "Bearer " + process.env.GHL_TOKEN, Version: "2021-07-28", "Content-Type": "application/json", Accept: "application/json" });
const LOC = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";
const ghl = {
  async contact(id) {
    const r = await fetch(API + "/contacts/" + encodeURIComponent(id), { headers: H() });
    if (!r.ok) return null;
    const j = await r.json(), c = j.contact || j;
    return c && c.locationId === LOC() ? c : null;                    // only our own account's contacts
  },
  async addNote(id, body) {
    const r = await fetch(API + "/contacts/" + encodeURIComponent(id) + "/notes", { method: "POST", headers: H(), body: JSON.stringify({ body }) });
    if (!r.ok) throw new Error("note " + r.status);
    const j = await r.json();
    return (j.note && j.note.id) || j.id || "";
  },
  async delNote(id, noteId) { await fetch(API + "/contacts/" + encodeURIComponent(id) + "/notes/" + encodeURIComponent(noteId), { method: "DELETE", headers: H() }); },
};

export default async (req) => {
  if (!process.env.GHL_TOKEN) return Response.json({ error: "off" }, { status: 503 });
  // Netlify turns a body sent as a form (curl's default) or as text into UTF-8 text before we see it, which wrecks photos and fonts.
  // So a file upload must say it is raw bytes; anything else is refused instead of being stored damaged.
  if (req.method === "PUT" && !/^application\/octet-stream\b/i.test(req.headers.get("content-type") || "")) return Response.json({ error: "send the file with the header Content-Type: application/octet-stream" }, { status: 415 });
  const body = req.method === "PUT" || req.method === "POST" ? await req.arrayBuffer() : null;
  try { return await admin(new URL(req.url), req.method, req.headers.get("x-draft-session"), body, { store: await openStore("drafts"), ghl }); }
  catch (e) { console.log("draft: " + e.message); return Response.json({ error: "try again" }, { status: 502 }); }
};
