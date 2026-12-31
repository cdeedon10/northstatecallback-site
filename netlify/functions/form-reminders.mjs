// Every day at 9 AM Pacific (17:00 UTC; 10 AM during summer time): email paying clients
// who haven't sent their welcome form yet. Logic: ../lib/reminders.mjs
import { runLive } from "../lib/reminders-live.mjs";

// Schedule turned off Dec 31 2026 (HighLevel closed).

export default async () => {
  try { console.log(JSON.stringify(await runLive())); }
  catch (e) { console.log("reminders failed: " + e.message); }
  return new Response("ok");
};
