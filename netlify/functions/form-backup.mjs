// /api/form-backup: the welcome pages send a text-only backup copy here right after the form
// goes through, in case Netlify files the real one under Spam. See ../lib/form-rescue.mjs.
//   POST (form fields)  -> keeps the copy for the check
//   GET  ?run=1         -> runs the check now (it also runs every 15 minutes: form-rescue-check.mjs).
//                          Harmless: it only acts on copies older than 10 minutes.
import { backupFrom, saveBackup } from "../lib/form-rescue.mjs";
import { openStore } from "../lib/welcome-done.mjs";
import { runRescue } from "../lib/form-rescue-live.mjs";

export const config = { path: "/api/form-backup" };

export default async (req) => {
  if (req.method === "GET") {
    if (new URL(req.url).searchParams.get("run") !== "1") return new Response("Not found", { status: 404 });
    try { return Response.json(await runRescue()); } catch (e) { console.log("form rescue: " + e.message); return Response.json({ error: "failed" }, { status: 500 }); }
  }
  if (req.method !== "POST") return new Response("no", { status: 405 });
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 100000) return new Response("too big", { status: 413 });
  let fields = {};
  try { for (const [k, v] of new URLSearchParams(await req.text())) fields[k] = Object.hasOwn(fields, k) ? fields[k] + ", " + v : v; } catch { return new Response("bad", { status: 400 }); }
  const entry = backupFrom(fields["form-name"], fields);
  if (!entry) return new Response("skipped");
  try { await saveBackup(await openStore("form-backup"), entry); } catch (e) { console.log("form backup save failed: " + e.message); return new Response("not saved", { status: 500 }); }
  return new Response("ok");
};
