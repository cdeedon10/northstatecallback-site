// Every minute: send the one trailing step signal for a tap that landed inside the 45 s combine window (build-fire.mjs).
// Off with BUILD_FIRE_OFF=yes. Sends only the fixed step sentence + contact id, same as the tap itself.
import { flushPendingStepsLive } from "../lib/build-fire.mjs";

// Schedule turned off Dec 31 2026 (HighLevel closed).

export default async () => {
  const r = await flushPendingStepsLive();
  if (r.length) console.log("step-flush", JSON.stringify(r));
  return new Response(JSON.stringify(r), { headers: { "content-type": "application/json" } });
};
