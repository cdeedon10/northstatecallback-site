// Outreach tab (owner page): today's Facebook messages, follow-ups, replies. Pure logic, no network.
// Shop data comes from the HighLevel Sales pipeline at request time; progress lives in Netlify Blobs (store "outreach").
// NOTHING here is sent anywhere: Chris copies each message and sends it himself from his own Facebook.
export const PER_DAY = 10;          // max new first messages a day (Meta limits bulk messaging)
export const FOLLOW1_DAYS = 3;      // first follow-up this many days after the first message
export const FOLLOW2_DAYS = 4;      // second follow-up this many days after the first follow-up
export const MAX_FOLLOW = 2;        // then stop, never more

// Wording is Chris's to change here. No numbers, no promises, no shop weak spots named (Chris's rules).
export const TEMPLATES = {
  // shops with NO website: free Google check. Shops that already have a website: missed calls + reviews (no website talk).
  firstSite: "Hi, it's Chris. I'm local here in the Redding area. I help contractors stop losing customers when they miss a call, and get more Google reviews from happy customers. Mind if I send you a quick idea for {shop}? No cost.",
  first: "Hi, it's Chris. I'm local here in the Redding area. I help contractors land more qualified jobs and stop losing customers when they miss a call. Mind if I send you a quick look at how {shop} shows up on Google? No cost.",
  follow1: "Hi, just making sure my message didn't get buried. Happy to send that quick idea for {shop}. No strings.",
  follow2: "Last note from me. If a quick idea for {shop} would help, just reply yes. If not, no worries at all."
};

// closer to Redding first, then other tags; high-ticket trades first within a group
const NEAR = { "local-1": 0, "nearby-2": 1, "city-unknown": 2 };
const TRADE = ["plumbing", "plumber", "electrical", "electrician", "hvac", "roofing", "roofer", "septic", "excavation", "general", "concrete"];

export function shopFrom(opp) {
  const c = opp.contact || {};
  const tags = (c.tags || []).map((t) => String(t).toLowerCase());
  const near = tags.find((t) => t in NEAR);
  const trade = tags.find((t) => TRADE.includes(t)) || "";
  if (tags.includes("called-before") || tags.includes("not-interested") || tags.includes("bad-prospect") || tags.includes("client")) return null;
  const name = String(c.companyName || c.name || opp.name || "").trim();
  if (!name || !(c.id || opp.contactId)) return null;
  return { id: c.id || opp.contactId, shop: name, phone: c.phone || "", trade, rank: (near in NEAR ? NEAR[near] : 3) * 10 + (trade ? TRADE.indexOf(trade) : 9) / 100 };
}

export function msg(kind, shop, site) { return TEMPLATES[kind === "first" && site ? "firstSite" : kind].replace(/\{shop\}/g, shop); }

// Messengerable shops list (kept in Netlify Blobs, never in the repo): [{shop, fb, phone?, trade?, site?: true if the shop has a website}]
export function listFrom(arr) {
  const out = [];
  for (const x of Array.isArray(arr) ? arr : []) {
    const shop = String((x && x.shop) || "").trim().slice(0, 80);
    const fb = String((x && x.fb) || "").trim();
    if (!shop || !/^https:\/\/(www\.)?facebook\.com\//.test(fb)) continue;
    const id = shop.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
    if (!id) continue;
    out.push({ id, shop, fb, phone: String(x.phone || "").slice(0, 30), trade: String(x.trade || "").slice(0, 20), site: !!x.site, rank: Number.isFinite(x.rank) ? x.rank : out.length });
  }
  return out;
}

export const fbSearch = (shop) => "https://www.facebook.com/search/pages?q=" + encodeURIComponent(shop + " Redding CA");

const DAY = 86400000;
// state: { [contactId]: { s: "sent" | "replied" | "skip", at: ISO of last touch, n: follow-ups sent, first: ISO } }
export function buildView(shops, state, nowMs, dayStartMs) {
  const st = state || {};
  const open = shops.filter((s) => !st[s.id]).sort((a, b) => a.rank - b.rank || a.shop.localeCompare(b.shop));
  const sentToday = Object.values(st).filter((x) => x.first && Date.parse(x.first) >= dayStartMs).length;
  const left = Math.max(0, PER_DAY - sentToday);
  const byId = new Map(shops.map((s) => [s.id, s]));
  const follow = [], replied = [];
  for (const [id, x] of Object.entries(st)) {
    const s = byId.get(id) || { id, shop: x.shop || "(shop)", phone: "", trade: "" };
    const name = s.shop || x.shop;
    if (x.s === "replied") replied.push({ ...s, shop: name, at: x.at });
    if (x.s !== "sent" || (x.n || 0) >= MAX_FOLLOW) continue;
    const due = Date.parse(x.at) + ((x.n || 0) === 0 ? FOLLOW1_DAYS : FOLLOW2_DAYS) * DAY;
    if (nowMs >= due) follow.push({ ...s, shop: name, n: x.n || 0, kind: (x.n || 0) === 0 ? "follow1" : "follow2", at: x.at });
  }
  return {
    today: open.slice(0, left).map((s) => ({ ...s, text: msg("first", s.shop, s.site), fb: s.fb || fbSearch(s.shop) })),
    follow: follow.map((f) => ({ ...f, text: msg(f.kind, f.shop, f.site), fb: f.fb || fbSearch(f.shop) })),
    replied: replied.sort((a, b) => String(b.at).localeCompare(String(a.at))),
    counts: { sentToday, left, waiting: Object.values(st).filter((x) => x.s === "sent").length, replied: replied.length, openLeft: open.length }
  };
}

export function applyOutreach(state, a, nowIso) {
  const st = { ...(state || {}) };
  const id = String((a && a.id) || "").replace(/[^\w]/g, "");
  if (!id) throw new Error("bad id");
  const cur = st[id];
  switch (a.action) {
    case "sent": st[id] = { s: "sent", at: nowIso, first: nowIso, n: 0, shop: String(a.shop || "").slice(0, 80) }; break;
    case "followed": if (!cur || cur.s !== "sent") throw new Error("not sent"); st[id] = { ...cur, at: nowIso, n: (cur.n || 0) + 1 }; break;
    case "replied": st[id] = { ...(cur || { first: nowIso, n: 0, shop: String(a.shop || "").slice(0, 80) }), s: "replied", at: nowIso }; break;
    case "skip": st[id] = { s: "skip", at: nowIso, shop: String(a.shop || "").slice(0, 80) }; break;
    case "undo": delete st[id]; break;
    default: throw new Error("bad action");
  }
  return st;
}
