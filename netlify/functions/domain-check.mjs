// /api/domain-check?c=&k=  -> is the owner's web address pointed at the new site yet? (start.html "Connect your web address" step)
// Needs the same signed start link as /api/start. Works only after we add tag "connect-go" (we added the address in HighLevel).
// Public DNS lookups only. When both settings are right it adds tag "connect-dns-ok" once and sends Claude the step signal
// so the last HighLevel step (link the address to the site, SSL) starts at once. Claude adds "start-connect-ok" when the site loads.
import { startSecret, checkKey, isClient } from "../lib/start-page.mjs";
import { checkRecords, liveLookup, wanted } from "../lib/connect-check.mjs";

export const config = { path: "/api/domain-check" };
const API = "https://services.leadconnectorhq.com";
const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

async function ghl(path, body, method = "GET") {
  const res = await fetch(API + path, { method, headers: { Authorization: "Bearer " + process.env.GHL_TOKEN, Version: "2021-07-28", "Content-Type": "application/json", Accept: "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(method + " " + path.split("?")[0] + " " + res.status);
  return text ? JSON.parse(text) : {};
}

export default async (req) => {
  const secret = startSecret();
  if (!secret || !process.env.GHL_TOKEN) return json({ error: "off" }, 503);
  const url = new URL(req.url), c = url.searchParams.get("c"), k = url.searchParams.get("k");
  if (!checkKey(secret, c, k)) return json({ error: "bad link" }, 404);
  try {
    const r = await ghl("/contacts/" + encodeURIComponent(c)), contact = r.contact || r;
    if (!isClient(contact, LOCATION())) return json({ error: "bad link" }, 404);
    const tags = contact.tags || [];
    if (!tags.includes("connect-go")) return json({ state: "wait" });
    const { domainFromNotes } = await import("../lib/start-page.mjs");
    const notes = (await ghl("/contacts/" + c + "/notes")).notes || [];
    const domain = domainFromNotes(notes).domain.toLowerCase().replace(/^www\./, "");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return json({ state: "wait" });
    const res = await checkRecords(domain, liveLookup());
    if (res.allOk && !tags.includes("connect-dns-ok")) {
      await ghl("/contacts/" + c + "/tags", { tags: ["connect-dns-ok"] }, "POST");
      try { const { fireStepLive } = await import("../lib/build-fire.mjs"); console.log("connect fire: " + await fireStepLive(c, "connect", contact)); } catch (e) { console.log("connect fire failed: " + String((e && e.message) || e).slice(0, 80)); }
    }
    return json({ state: res.allOk ? "ok" : "fix", ...res, want: wanted() });
  } catch (e) {
    console.log("domain-check: " + e.message);
    return json({ error: "try again" }, 502);
  }
};
