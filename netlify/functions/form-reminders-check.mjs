// Run the reminder check now (for testing): /api/form-reminders?key=<REMINDER_RUN_KEY>
// Off unless the Netlify secret REMINDER_RUN_KEY is set.
import { runLive } from "../lib/reminders-live.mjs";

export const config = { path: "/api/form-reminders" };

export default async (req) => {
  const key = process.env.REMINDER_RUN_KEY;
  if (!key || new URL(req.url).searchParams.get("key") !== key) return new Response("Not found", { status: 404 });
  try { return Response.json(await runLive()); }
  catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
};
