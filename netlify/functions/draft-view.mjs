// /d/<token>/<page>: serves one private website draft (see ../lib/draft-host.mjs for how it is kept safe).
import { openStore } from "../lib/welcome-done.mjs";
import { view } from "../lib/draft-host.mjs";

export const config = { path: "/d/*" };

export default async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("no", { status: 405 });
  return view(new URL(req.url).pathname, { store: await openStore("drafts") });
};
