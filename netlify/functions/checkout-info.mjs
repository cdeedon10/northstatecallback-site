// The welcome pages call this right after payment: /api/checkout-info?session_id=cs_...
// 1. Returns the name, email and cell typed at Stripe checkout, so the form starts filled in.
// 2. Sends the "what happens next" email once (../lib/next-steps.mjs).
// Only works for a paid checkout from the last 14 days. Needs STRIPE_KEY (read: Checkout Sessions, Payment Links).
// Off switch: Netlify env NEXT_STEPS_OFF=yes stops the email (the prefill keeps working).
import { prefillFrom, isSession, sendNextStepsOnce } from "../lib/next-steps.mjs";
import { planFromRedirect } from "../lib/reminders.mjs";
import { stripe, gmailSend } from "../lib/reminders-live.mjs";
import { openStore, doneKeys, findDone } from "../lib/welcome-done.mjs";

export const config = { path: "/api/checkout-info" };

export default async (req) => {
  const id = new URL(req.url).searchParams.get("session_id") || "";
  const none = () => Response.json({}, { headers: { "Cache-Control": "no-store" } });
  if (!isSession(id) || !process.env.STRIPE_KEY) return none();
  let s;
  try { s = await stripe("/v1/checkout/sessions/" + id); } catch (e) { console.log("checkout-info: " + e.message); return none(); }
  const fill = prefillFrom(s);
  if (!fill) return none();
  if (process.env.NEXT_STEPS_OFF !== "yes" && process.env.GMAIL_APP_PASSWORD && s.payment_link) {
    try {
      const link = await stripe("/v1/payment_links/" + s.payment_link);
      const plan = planFromRedirect(link.after_completion && link.after_completion.redirect && link.after_completion.redirect.url);
      const cd = s.customer_details || {};
      const formDone = !!(await findDone(await openStore("welcome-done"), doneKeys({ cus: s.customer, email: cd.email, phones: [cd.phone] })));
      const r = await sendNextStepsOnce(s, plan, { stateStore: await openStore("welcome-reminders"), send: gmailSend, formDone,
        start: process.env.NEXT_STEPS_START, testTo: process.env.REMINDER_TEST_TO || "" });
      console.log("next steps email (" + id + "): " + r);
    } catch (e) { console.log("next steps email failed: " + e.message); }
  }
  return Response.json(fill, { headers: { "Cache-Control": "no-store" } });
};
