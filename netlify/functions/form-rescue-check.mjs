// Every 15 minutes: rescue welcome forms that Netlify filed under Spam. See ../lib/form-rescue.mjs.
import { runRescue } from "../lib/form-rescue-live.mjs";

// Schedule turned off Dec 31 2026 (HighLevel closed).

export default async () => {
  try { const r = await runRescue(); if (r.some((x) => x.result !== "waiting")) console.log("form rescue: " + JSON.stringify(r)); }
  catch (e) { console.log("form rescue failed: " + e.message); }
};
