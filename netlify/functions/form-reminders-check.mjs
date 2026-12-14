// Run the reminder check now (for testing): /api/form-reminders?key=<REMINDER_RUN_KEY>
// Add &sample=1 to email one sample reminder to REMINDER_TEST_TO instead.
// Off unless the Netlify secret REMINDER_RUN_KEY is set.
import { runLive, sendSample } from "../lib/reminders-live.mjs";

export const config = { path: "/api/form-reminders" };

export default async (req) => {
  const key = process.env.REMINDER_RUN_KEY;
  if (!key || new URL(req.url).searchParams.get("key") !== key) return new Response("Not found", { status: 404 });
  try { return Response.json(new URL(req.url).searchParams.get("sample") === "1" ? await sendSample() : await runLive()); }
  catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
};
