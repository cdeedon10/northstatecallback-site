// /api/form-draft: the welcome form saves its half-done answers here (text only, never the EIN or
// files) so Chris can open a client's work and finish it with them (Dec 21). Only for a real paid
// checkout (the form's paid-ref = Stripe session id). Kept 30 days. POST ?clear=1 deletes it once the form is sent.
import { isSession } from "../lib/next-steps.mjs";
import { stripe } from "../lib/reminders-live.mjs";
import { openStore } from "../lib/welcome-done.mjs";

export const config = { path: "/api/form-draft" };
const MAX_FIELD = 4000, MAX_FIELDS = 80;
const no = (s = 400) => new Response("no", { status: s });

export default async (req) => {
  if (req.method !== "POST") return no(405);
  if (Number(req.headers.get("content-length") || 0) > 100000) return no(413);
  const f = {};
  try { for (const [k, v] of new URLSearchParams(await req.text())) f[k] = Object.hasOwn(f, k) ? f[k] + ", " + v : v; } catch { return no(); }
  const ref = f["paid-ref"] || "";
  if (!isSession(ref) || !process.env.STRIPE_KEY) return no();
  const form = f["form-name"];
  if (form !== "setup-info" && form !== "website-info") return no();
  try {
    const store = await openStore("form-draft");
    if (new URL(req.url).searchParams.get("clear") === "1") { await store.delete(ref); return new Response("ok"); }
    const old = await store.get(ref, { type: "json" });
    if (!old) { const s = await stripe("/v1/checkout/sessions/" + ref); if (s.payment_status !== "paid" && s.status !== "complete") return no(); }
    const data = {};
    let n = 0;
    for (const [k, v] of Object.entries(f)) {
      if (typeof v !== "string" || !/^[a-z0-9-]{1,40}$/.test(k) || ["form-name", "ein", "bot-field", "paid-ref"].includes(k)) continue;
      if (++n > MAX_FIELDS) break;
      data[k] = v.slice(0, MAX_FIELD);
    }
    await store.setJSON(ref, { form, data, at: new Date().toISOString() });
    return new Response("ok");
  } catch (e) { console.log("form-draft: " + e.message); return no(500); }
};
