// /api/start-link: right after the welcome form is sent, the page asks for the owner's start page
// link so it can take them straight there (one flow: pay -> welcome form -> call time -> start page).
// POST: the same text fields as the form (no files, no EIN). Only answers for a form that matches a
// real paid Stripe checkout (its session id from the Stripe redirect, or the same email or cell).
// Waits a few seconds for the normal form event to make the client in HighLevel. If it never shows
// (Netlify filed the form under Spam), it makes the client itself, the same way the form event would.
import { backupFrom, matchPayment, rescuedData } from "../lib/form-rescue.mjs";
import { paidSessions } from "../lib/form-rescue-live.mjs";
import { startSecret, startLink } from "../lib/start-page.mjs";
import { welcomeToGhl, findWelcomeContact } from "./submission-created.mjs";

export const config = { path: "/api/start-link" };
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async (req) => {
  if (req.method !== "POST") return json({ error: "no" }, 405);
  if (Number(req.headers.get("content-length") || 0) > 100000) return json({ error: "too big" }, 413);
  const fields = {};
  try { for (const [k, v] of new URLSearchParams(await req.text())) fields[k] = Object.hasOwn(fields, k) ? fields[k] + ", " + v : v; } catch { return json({ error: "bad" }, 400); }
  const entry = backupFrom(fields["form-name"], fields);
  if (!entry || !startSecret() || !process.env.GHL_TOKEN) return json({ link: "" });
  try {
    if (!matchPayment(entry.data, await paidSessions())) return json({ link: "" });
    let contact = null;
    for (let i = 0; i < 3 && !contact; i++) { await sleep(i ? 2000 : 1500); contact = await findWelcomeContact(entry.data); }
    let id = contact && contact.id;
    if (!id) { id = await welcomeToGhl(entry.form, rescuedData(entry.data)); if (id) console.log("start-link: form event hadn't run, made the client here: " + id); }
    return json({ link: id ? startLink(startSecret(), id) : "" });
  } catch (e) {
    console.log("start-link: " + e.message);
    return json({ link: "" });
  }
};
