// Every hour: "Your setup call is tomorrow" email to owners who still have start-page steps open.
// Logic: ../lib/call-reminder.mjs. Sends only 8 AM-7 PM Pacific, once per booking.
import { runCallRemindersLive } from "../lib/call-reminder-live.mjs";

// Schedule turned off Dec 31 2026 (HighLevel closed).

export default async () => {
  try { const r = await runCallRemindersLive(); if (r.length) console.log("call reminders: " + JSON.stringify(r)); }
  catch (e) { console.log("call reminders failed: " + e.message); }
};
