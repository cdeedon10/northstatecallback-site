// /api/start: backs the owner "start here" page (start.html). See ../lib/start-page.mjs.
//   GET  ?c=&l=&k=                      -> { first, business, plan, steps, done, stripeUrl }
//   POST {c, l, k, step, done:true|false} -> ticks or unticks a step (GHL tag "start-<step>")
//   GET  ?make=<contact id>&l=<sub-account id>&key=<START_ADMIN_KEY> -> { link }  (Claude's hourly check uses this)
// Netlify secrets (never in this repo): START_SECRET (signs links), START_ADMIN_KEY (makes links), GHL_TOKEN (already there).
import { checkKey, startLink, pageInfo, isClient, STEP_IDS, doneTag } from "../lib/start-page.mjs";

export const config = { path: "/api/start" };

const API = "https://services.leadconnectorhq.com";
const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

async function ghl(path, body, method = "GET") {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: "Bearer " + process.env.GHL_TOKEN, Version: "2021-07-28", "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(method + " " + path.split("?")[0] + " " + res.status + " " + text.slice(0, 200));
  return text ? JSON.parse(text) : {};
}

async function loadClient(c) {
  const r = await ghl("/contacts/" + encodeURIComponent(c));
  const contact = r.contact || r;
  return isClient(contact, LOCATION()) ? contact : null;
}

export default async (req) => {
  const secret = process.env.START_SECRET;
  if (!secret || !process.env.GHL_TOKEN) return json({ error: "off" }, 503);
  const url = new URL(req.url);

  try {
    if (req.method === "GET" && url.searchParams.get("make")) {
      const admin = process.env.START_ADMIN_KEY;
      if (!admin || url.searchParams.get("key") !== admin) return json({ error: "no" }, 403);
      const c = url.searchParams.get("make"), l = url.searchParams.get("l") || "";
      if (!(await loadClient(c))) return json({ error: "not a client" }, 404);
      return json({ link: startLink(secret, c, l) });
    }

    if (req.method === "GET") {
      const c = url.searchParams.get("c"), l = url.searchParams.get("l") || "", k = url.searchParams.get("k");
      if (!checkKey(secret, c, l, k)) return json({ error: "bad link" }, 404);
      const contact = await loadClient(c);
      if (!contact) return json({ error: "bad link" }, 404);
      return json(pageInfo(contact, l));
    }

    if (req.method === "POST") {
      let b;
      try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
      const { c, l = "", k, step } = b || {};
      if (!checkKey(secret, c, l, k) || !STEP_IDS.includes(step)) return json({ error: "bad" }, 400);
      const contact = await loadClient(c);
      if (!contact) return json({ error: "bad link" }, 404);
      const info = pageInfo(contact, l);
      if (!info.steps.includes(step)) return json({ error: "bad" }, 400);
      await ghl("/contacts/" + c + "/tags", { tags: [doneTag(step)] }, b.done === false ? "DELETE" : "POST");
      const done = b.done === false ? info.done.filter((s) => s !== step) : [...new Set([...info.done, step])];
      return json({ ok: true, done });
    }
  } catch (e) {
    console.log("start: " + e.message);
    return json({ error: "try again" }, 502);
  }
  return json({ error: "bad" }, 405);
};
