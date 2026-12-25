// /api/draft: upload / list / delete private website drafts. Needs the secret DRAFT_KEY (Netlify env) in header x-draft-key.
// Off (503) until DRAFT_KEY is set (24+ characters). See ../lib/draft-host.mjs.
import { openStore } from "../lib/welcome-done.mjs";
import { admin } from "../lib/draft-host.mjs";

export const config = { path: "/api/draft" };

export default async (req) => {
  const key = process.env.DRAFT_KEY || "";
  const body = req.method === "PUT" || req.method === "POST" ? await req.arrayBuffer() : null;
  try { return await admin(new URL(req.url), req.method, req.headers.get("x-draft-key"), body, { key, store: await openStore("drafts") }); }
  catch (e) { console.log("draft: " + e.message); return Response.json({ error: "try again" }, { status: 502 }); }
};
