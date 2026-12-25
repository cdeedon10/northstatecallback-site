// /api/start: backs the owner "start here" page (start.html). See ../lib/start-page.mjs.
//   GET  ?c=&l=&k=                      -> { first, business, plan, steps, done, ok, built, l, idUrl, stripeUrl, domain, where, email }
//   POST {c, l, k, step, done:true|false} -> ticks or unticks a step (GHL tag "start-<step>")
// The link itself is made when the welcome form comes in (submission-created.mjs adds it as a note
// on the GHL contact, and the Hub picks it up). Netlify secrets (never in this repo): GHL_TOKEN (also signs the links unless START_SECRET is set).
import { startSecret, checkKey, pageInfo, isClient, STEP_IDS, doneTag, domainFromNotes, subAccountFromNotes, sitePreviewFromNotes, SITE_ROUNDS, LOGIN_STEPS, BUILT_TAG } from "../lib/start-page.mjs";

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

// "Looks good, go ahead" / "I want a change" on the website preview card. Only while a version is waiting (tag site-preview-ready).
async function siteAction(b, c, k) {
  if (!checkKey(startSecret(), c, k) || !["approve", "change"].includes(b.site)) return json({ error: "bad" }, 400);
  const contact = await loadClient(c);
  if (!contact) return json({ error: "bad link" }, 404);
  const tags = contact.tags || [], info = pageInfo(contact, "");
  if (!info.site.has) return json({ error: "bad" }, 400);
  if (tags.includes("site-approved")) return json({ ok: true, state: "approved" });   // already done (double tap)
  if (!tags.includes("site-preview-ready") || tags.includes("site-change-requested")) return json({ error: "not ready" }, 409);
  if (b.site === "approve") {
    await ghl("/contacts/" + c + "/tags", { tags: ["site-approved"] }, "POST");
    await ghl("/contacts/" + c + "/tags", { tags: ["site-preview-ready"] }, "DELETE").catch(() => {});
    await siteFire(c, contact);
    return json({ ok: true, state: "approved" });
  }
  const text = String(b.text == null ? "" : b.text).replace(/\r/g, "").trim().slice(0, 1500);
  if (!text) return json({ error: "empty" }, 400);
  const round = info.site.round + 1;
  await ghl("/contacts/" + c + "/notes", { body: "Site change request: " + text + "\n\nRound " + round + " of " + SITE_ROUNDS + (round > SITE_ROUNDS ? " (past the 2 included: reply before doing it)" : "") }, "POST");
  // Same alert path as the page's "Need something changed?" box (workflow "Change request alert": inbox note + HighLevel app alert to Chris, never a text).
  const field = process.env.GHL_CHANGE_FIELD_ID || "wW4aIqkK4oOXzbob1JdY";
  await ghl("/contacts/" + c, { customFields: [{ id: field, field_value: ("Website change: " + text).slice(0, 2000) }] }, "PUT").catch((e) => console.log("site change field: " + e.message));
  await ghl("/contacts/" + c + "/tags", { tags: ["site-change-requested", "site-round-" + round, "change-request-todo", "change-request-new"] }, "POST");
  await ghl("/contacts/" + c + "/tags", { tags: ["site-preview-ready"] }, "DELETE").catch(() => {});
  await siteFire(c, contact);
  return json({ ok: true, state: "changes", round });
}
async function siteFire(c, contact) {
  try { const { fireStepLive } = await import("../lib/build-fire.mjs"); console.log("site fire: " + await fireStepLive(c, "site", contact)); }
  catch (e) { console.log("site fire failed: " + String((e && e.message) || e).slice(0, 80)); }
}

export default async (req) => {
  const secret = startSecret();
  if (!secret || !process.env.GHL_TOKEN) return json({ error: "off" }, 503);
  const url = new URL(req.url);

  try {
    if (req.method === "GET") {
      const c = url.searchParams.get("c"), l = url.searchParams.get("l") || "", k = url.searchParams.get("k");
      if (!checkKey(secret, c, k)) return json({ error: "bad link" }, 404);
      const contact = await loadClient(c);
      if (!contact) return json({ error: "bad link" }, 404);
      let extra = {};
      const tags = contact.tags || [];
      if (tags.some((t) => /domain/.test(t)) || (tags.includes(BUILT_TAG) && !l) || tags.includes("site-preview-ready")) {
        try {
          const notes = (await ghl("/contacts/" + c + "/notes")).notes || [];
          extra = { ...domainFromNotes(notes), sub: subAccountFromNotes(notes), preview: sitePreviewFromNotes(notes) };
        } catch (e) { console.log("start notes: " + e.message); }
      }
      return json(pageInfo(contact, l, extra));
    }

    if (req.method === "POST") {
      let b;
      try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
      const { c, l = "", k, step } = b || {};
      if (b && b.site) return await siteAction(b, c, k);
      if (!checkKey(secret, c, k) || !STEP_IDS.includes(step)) return json({ error: "bad" }, 400);
      const contact = await loadClient(c);
      if (!contact) return json({ error: "bad link" }, 404);
      const info = pageInfo(contact, l);
      if (!info.steps.includes(step)) return json({ error: "bad" }, 400);
      if (LOGIN_STEPS.includes(step) && !info.built && b.done !== false) return json({ error: "not built yet" }, 409);
      if (step === "domain" && b.resend === true) {
        // "Send me a new request" (GoDaddy): tag it and wake our check. Does NOT tick the step.
        await ghl("/contacts/" + c + "/tags", { tags: ["domain-resend"] }, "POST");
        try { const { fireStepLive } = await import("../lib/build-fire.mjs"); console.log("resend fire: " + await fireStepLive(c, "domain", contact)); }
        catch (e) { console.log("resend fire failed: " + String((e && e.message) || e).slice(0, 80)); }
        return json({ ok: true, done: info.done });
      }
      await ghl("/contacts/" + c + "/tags", { tags: [doneTag(step)] }, b.done === false ? "DELETE" : "POST");
      const done = b.done === false ? info.done.filter((s) => s !== step) : [...new Set([...info.done, step])];
      if (b.done !== false) {
        // Start the check right away instead of at the next scheduled run (build-fire.mjs; the scheduled check stays as the backup).
        try { const { fireStepLive } = await import("../lib/build-fire.mjs"); console.log("step fire: " + await fireStepLive(c, step, contact)); }
        catch (e) { console.log("step fire failed: " + String((e && e.message) || e).slice(0, 80)); }
      }
      return json({ ok: true, done });
    }
  } catch (e) {
    console.log("start: " + e.message);
    return json({ error: "try again" }, 502);
  }
  return json({ error: "bad" }, 405);
};
