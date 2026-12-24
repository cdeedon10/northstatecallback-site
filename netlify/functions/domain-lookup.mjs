// "Find where it's kept" button on the welcome forms: /api/domain-lookup?d=smithplumbing.com
// Looks up a web address the owner typed and says:
//   - which company it was bought from (the registrar), from public RDAP records (the new WHOIS),
//   - where its settings (DNS) are run, from its name servers (often the same company, not always),
//   - whether email runs on it (MX records), so we never break their email when we connect the site.
// Public data only. No keys, nothing saved. Short timeouts; a part that can't be checked is left empty.

import { resolveMx, resolveNs } from "node:dns/promises";

export const config = { path: "/api/domain-lookup" };

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

// Companies we have simple steps for. Match on registrar name or name-server host.
// key -> [label, registrar-name test, name-server test]
const KNOWN = [
  ["godaddy", "GoDaddy", /godaddy|wild west domains/i, /domaincontrol\.com$/i],
  ["squarespace", "Squarespace", /squarespace|google/i, /squarespacedns|googledomains\.com$|squarespace\.com$/i],
  ["wix", "Wix", /\bwix\b/i, /wixdns\.net$/i],
  ["namecheap", "Namecheap", /namecheap/i, /registrar-servers\.com$/i],
  ["porkbun", "Porkbun", /porkbun/i, /porkbun\.com$/i],
  ["cloudflare", "Cloudflare", /cloudflare/i, /cloudflare\.com$/i],
  ["ionos", "IONOS", /ionos|1&1/i, /ui-dns\.(com|org|biz|de)$/i],
  ["networksolutions", "Network Solutions", /network solutions/i, /worldnic\.com$/i],
  ["bluehost", "Bluehost", /bluehost|fastdomain/i, /bluehost\.com$/i],
  ["hostinger", "Hostinger", /hostinger/i, /dns-parking\.com$|hostinger/i],
  ["shopify", "Shopify", /shopify/i, /shopify/i],
  ["hostgator", "HostGator", /hostgator/i, /hostgator\.com$/i],
  ["dynadot", "Dynadot", /dynadot/i, /dynadot\.com$/i],
  ["namecom", "Name.com", /name\.com/i, /name\.com$/i],
];

export function normalizeDomain(raw) {
  let d = String(raw || "").trim().toLowerCase();
  d = d.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[\/?#:\s]/)[0].replace(/\.$/, "");
  if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d)) return "";
  return d;
}

export function matchCompany(registrar, nameServers) {
  const byReg = KNOWN.find(([, , r]) => registrar && r.test(registrar));
  const byNs = KNOWN.find(([, , , n]) => (nameServers || []).some((h) => n.test(h)));
  const pick = (k) => (k ? { key: k[0], name: k[1] } : null);
  return { bought: pick(byReg), dns: pick(byNs) };
}

export function emailProvider(mx) {
  if (!mx || !mx.length) return "";
  const h = mx.map((m) => String(m.exchange || m).toLowerCase()).join(" ");
  if (/google|googlemail/.test(h)) return "Google (Gmail for business)";
  if (/outlook\.com|protection\.outlook/.test(h)) return "Microsoft (Outlook)";
  if (/secureserver\.net/.test(h)) return "GoDaddy email";
  if (/zoho/.test(h)) return "Zoho";
  if (/registrar-servers|privateemail/.test(h)) return "Namecheap email";
  if (/wix/.test(h)) return "Wix email";
  return "Yes (" + mx[0].exchange + ")";
}

async function getJson(url, ms = 6000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { accept: "application/rdap+json, application/json" }, redirect: "follow" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

let bootstrap = null; // IANA list of which RDAP server handles each ending (.com, .net, ...)
async function rdapBase(tld) {
  if (!bootstrap) bootstrap = await getJson("https://data.iana.org/rdap/dns.json");
  const hit = (bootstrap.services || []).find(([tlds]) => tlds.includes(tld));
  return hit ? hit[1][0].replace(/\/?$/, "/") : "";
}

function registrarName(rdap) {
  const ent = (rdap.entities || []).find((e) => (e.roles || []).includes("registrar"));
  if (!ent) return "";
  const card = ent.vcardArray && ent.vcardArray[1];
  const fn = card && card.find((x) => x[0] === "fn");
  return fn ? String(fn[3]) : "";
}

export default async (req) => {
  const d = normalizeDomain(new URL(req.url).searchParams.get("d"));
  if (!d) return json({ ok: false, error: "That doesn't look like a web address. Example: smithplumbing.com" }, 400);
  const tld = d.split(".").pop();

  const rdapP = (async () => {
    const base = await rdapBase(tld);
    const data = await getJson((base || "https://rdap.org/") + "domain/" + d);
    return { registrar: registrarName(data), ns: (data.nameservers || []).map((n) => String(n.ldhName || "").toLowerCase()).filter(Boolean) };
  })();
  const [rdap, ns, mx] = await Promise.allSettled([rdapP, resolveNs(d), resolveMx(d)]);

  if (rdap.status === "rejected" && ns.status === "rejected") {
    return json({ ok: true, domain: d, found: false });
  }
  const registrar = rdap.status === "fulfilled" ? rdap.value.registrar : "";
  const nameServers = ns.status === "fulfilled" ? ns.value.map((h) => h.toLowerCase()) : rdap.status === "fulfilled" ? rdap.value.ns : [];
  const { bought, dns } = matchCompany(registrar, nameServers);
  return json({
    ok: true,
    domain: d,
    found: true,
    registrar,
    nameServers,
    bought,
    // Where the owner (or we) must go to point it at the new site: the name-server company if we know it.
    where: dns || bought,
    email: mx.status === "fulfilled" ? emailProvider(mx.value) : "",
  });
};
