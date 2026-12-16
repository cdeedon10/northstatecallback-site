// /api/call-reminders?dry=1[&at=ISO time]: shows what the hourly "setup call is tomorrow" check
// would send, without sending anything. Only booking ids and step names come back, no names or emails.
import { runCallRemindersLive } from "../lib/call-reminder-live.mjs";

export const config = { path: "/api/call-reminders" };

export default async (req) => {
  const u = new URL(req.url);
  if (u.searchParams.get("dry") !== "1") return new Response("Not found", { status: 404 });
  const at = Date.parse(u.searchParams.get("at") || "");
  try { return Response.json(await runCallRemindersLive({ dry: true, now: at || 0 }), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { console.log("call reminders dry: " + e.message); return Response.json({ error: e.message.split(" ").slice(0, 3).join(" ") }, { status: 500 }); }
};
