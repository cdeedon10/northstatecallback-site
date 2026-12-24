// Connect-your-web-address check (Dec 24 2026). The owner adds two settings at their domain company:
//   A record  @    -> HighLevel's address   (the main web address, like smithplumbing.com)
//   CNAME     www  -> HighLevel's site host  (www.smithplumbing.com)
// This looks at the PUBLIC DNS only (no login, nothing changed) and says in plain words what is right and what is not.
// Values: HighLevel help article 48001153720 (read Dec 24). Claude confirms them in HighLevel's Add Domain screen before
// adding tag "connect-go"; if they differ, set Netlify vars CONNECT_A / CONNECT_CNAME (never edit the page).
import { Resolver } from "node:dns/promises";

export const wanted = () => ({ a: process.env.CONNECT_A || "162.159.140.166", cname: (process.env.CONNECT_CNAME || "sites.ludicrous.cloud").toLowerCase() });

const lc = (x) => String(x).toLowerCase().replace(/\.$/, "");
const none = (e) => e && /ENODATA|ENOTFOUND|NXDOMAIN|NOTFOUND|ESERVFAIL|ENODOMAIN/.test(String(e.code || e.message));

// Real lookups through two public resolvers (they cache by the record's TTL, so a change can take up to an hour to show).
export function liveLookup() {
  const r = new Resolver({ timeout: 4000, tries: 2 }); r.setServers(["1.1.1.1", "8.8.8.8"]);
  const safe = async (fn) => { try { return await fn(); } catch (e) { if (none(e)) return []; throw e; } };
  return {
    a: (h) => safe(() => r.resolve4(h)),
    aaaa: (h) => safe(() => r.resolve6(h)),
    cname: (h) => safe(() => r.resolveCname(h)),
  };
}

// Plain-words result. look = { a(host), aaaa(host), cname(host) } each returns an array of strings.
export async function checkRecords(domain, look, want = wanted()) {
  const www = "www." + domain;
  const [a, aaaa, wwwCname, wwwA, wwwAaaa] = await Promise.all([look.a(domain), look.aaaa(domain), look.cname(www), look.a(www), look.aaaa(www)]);
  const problems = [];
  // Main address (@)
  const others = a.filter((ip) => ip !== want.a);
  let rootOk = a.includes(want.a) && !others.length;
  if (!a.length) problems.push({ where: "@", text: "We can't find the @ setting yet. Add it, or give it a few minutes." });
  else if (!a.includes(want.a)) problems.push({ where: "@", text: "Your @ setting still points to " + others.join(", ") + ". Change that one to the number we gave you. Don't add a second one." });
  else if (others.length) problems.push({ where: "@", text: "There's another @ setting pointing to " + others.join(", ") + ". Delete it and keep only ours." });
  // www
  const wc = wwwCname.map(lc);
  let wwwOk = (wc.length ? wc.includes(want.cname) && wc.length === 1 : wwwA.length > 0 && wwwA.every((ip) => ip === want.a));
  if (!wc.length && !wwwA.length) problems.push({ where: "www", text: "We can't find the www setting yet. Add it, or give it a few minutes." });
  else if (wc.length && !wwwOk) problems.push({ where: "www", text: "Your www setting still points to " + wc.join(", ") + ". Change it to the name we gave you." });
  else if (!wc.length && !wwwOk) problems.push({ where: "www", text: "Your www setting points to " + wwwA.filter((ip) => ip !== want.a).join(", ") + ". Change it to the name we gave you (a CNAME)." });
  // Old IPv6 records send some visitors to the old site even when the rest is right.
  const v6 = [...aaaa, ...wwwAaaa];
  if (v6.length) { problems.push({ where: "AAAA", text: "Delete the AAAA setting(s) for @ or www. They still send some visitors to your old site." }); }
  const allOk = rootOk && wwwOk && !v6.length;
  return { domain, want, root: { ok: rootOk, found: a }, www: { ok: wwwOk, found: wc.length ? wc : wwwA }, aaaa: v6, problems, allOk };
}
