// /api/owner-biz: private business info + document files for the owner page. Header x-staff-key = STAFF_KEY.
//   GET               -> { fields, links, docs, kinds, defs }
//   GET ?doc=<id>     -> the file itself
//   POST {action}     -> setFields / addLink / delLink / delDoc (see lib/owner-biz.mjs)
//   POST ?upload=1&name=..&kind=..  (raw file bytes as the body, up to 4 MB) -> saves a document
// Everything lives in Netlify Blobs (stores "owner" key "biz" and "owner-docs"), never in the repo.
import { checkStaff } from "../lib/staff.mjs";
import { openStore } from "../lib/welcome-done.mjs";
import { FIELDS, DOC_KINDS, MAX_DOC, emptyBiz, applyBiz, newDoc } from "../lib/owner-biz.mjs";

export const config = { path: "/api/owner-biz" };
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

export default async (req) => {
  if (!checkStaff(req.headers.get("x-staff-key"))) return json({ error: "no" }, 404);
  let store, docs;
  try { store = await openStore("owner"); docs = await openStore("owner-docs"); } catch { return json({ error: "storage" }, 503); }
  const biz = (await store.get("biz", { type: "json" }).catch(() => null)) || emptyBiz();
  const url = new URL(req.url);
  if (req.method === "GET") {
    const id = url.searchParams.get("doc");
    if (id) {
      const d = (biz.docs || []).find((x) => x.id === id);
      const data = d && (await docs.get("doc/" + id, { type: "arrayBuffer" }).catch(() => null));
      if (!data) return json({ error: "not found" }, 404);
      return new Response(data, { headers: { "Content-Type": d.type, "Content-Disposition": 'attachment; filename="' + d.name.replace(/[^\w. -]/g, "_") + '"', "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    }
    return json({ fields: biz.fields || {}, links: biz.links || [], docs: (biz.docs || []).sort((a, b) => b.at.localeCompare(a.at)), kinds: DOC_KINDS, defs: FIELDS, max: MAX_DOC });
  }
  if (req.method !== "POST") return json({ error: "bad" }, 405);
  try {
    if (url.searchParams.get("upload")) {
      const buf = await req.arrayBuffer();
      const d = newDoc({ name: url.searchParams.get("name"), kind: url.searchParams.get("kind"), size: buf.byteLength, type: req.headers.get("content-type") });
      if ((biz.docs || []).length >= 60) throw new Error("full");
      await docs.set("doc/" + d.id, buf);
      const nb = { ...biz, docs: [...(biz.docs || []), d] };
      await store.setJSON("biz", nb);
      return json({ ok: true, doc: d });
    }
    const a = await req.json();
    if (a && a.action === "delDoc") await docs.delete("doc/" + String(a.id || "").replace(/[^\w]/g, "")).catch(() => {});
    const nb = applyBiz(biz, a || {});
    await store.setJSON("biz", nb);
    return json({ ok: true });
  } catch (e) { return json({ error: String(e.message || "bad").slice(0, 60) }, 400); }
};
