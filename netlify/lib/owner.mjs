// Owner page logic (Chris only). Pure functions, no network: /api/owner (netlify/functions/owner.mjs) feeds them.
// Money here is TRACKING for Chris and his tax person. It is not tax advice.

export const CATS = { soft: "Software and web", client: "Client costs", gear: "Equipment", ads: "Advertising", pro: "Legal and fees", phone: "Phone", wallet: "HighLevel wallet top-up (not counted)", car: "Car and miles", other: "Other" };
export const MILE_RATE = { 2026: 0.725 }; // IRS cents per business mile. Add each year when the IRS sets it.
export const AI_LIMIT = 150; // GHL AI Suite monthly spending limit per account (AI only). Chris checked Dec 19.
export const SALES_PIPELINE = "BGtIgOeRvvaexbYDF2lI";
export const SALES_STAGES = [
  ["d7641f84-ba5c-44b1-a831-eb25fb7b553b", "To call"],
  ["c45c6724-b58c-47a5-93f7-271e1ecedc2b", "No answer"],
  ["2924f15e-c641-4652-bf28-2fae0f608483", "Call back"],
  ["c5776418-0150-4b91-a6bc-400a5cd3dbdd", "Demo booked"],
  ["7572e48e-6143-4b6f-a4cd-0cbb3e1cbdf9", "Signed"],
  ["23e3a578-1686-4475-a46d-0f3393358d0b", "Not interested"],
];

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(n * 100) / 100;
const ymd = (d) => d.toISOString().slice(0, 10);
const clean = (v) => (v == null ? "" : String(v).trim());

export function emptyBook() {
  return { costs: [], bills: [], income: [], pays: [], pct: 25, done: {}, ghlMap: {}, aiNow: {}, testIds: [] };
}

// One-time business dates Chris wants to see. key = stable id used for "Done". Edit here when plans change.
export const BIZ_DATES = [
  { key: "ghl-offer-2026", date: "2026-12-27", what: "HighLevel 50% off offer ends tonight (about midnight)", link: "https://app.ardeonsystems.com" },
  { key: "troy-call-2026", date: "2026-12-29", what: "Call Troy to confirm Wednesday's meeting" },
  { key: "troy-meet-2026", date: "2026-12-30", what: "Meet Troy (Fords Backhoe and Septic), 11 to 1, in person" },
  { key: "ghl-charge-2026", date: "2026-12-31", what: "HighLevel Unlimited trial charge (about this day)", link: "https://app.ardeonsystems.com" },
  { key: "llc-switch-2027", date: "2027-01-02", what: "Switch everything to the name Ardeon Systems LLC" },
  { key: "jan4-2027", date: "2027-01-04", what: "LLC bank account and Stripe moved to the LLC, then A2P", link: "https://dashboard.stripe.com/settings/account" },
  { key: "license-2027", date: "2027-01-11", what: "City business license (Redding)" },
  { key: "tax-2027-01-15", date: "2027-01-15", what: "Estimated tax payment due (federal and California)", link: "https://www.irs.gov/payments/direct-pay" },
  { key: "tax-2027-04-15", date: "2027-04-15", what: "Estimated tax payment due (federal and California)", link: "https://www.irs.gov/payments/direct-pay" },
  { key: "tax-2027-06-15", date: "2027-06-15", what: "Estimated tax payment due (federal and California)", link: "https://www.irs.gov/payments/direct-pay" },
  { key: "tax-2027-09-15", date: "2027-09-15", what: "Estimated tax payment due (federal only)", link: "https://www.irs.gov/payments/direct-pay" },
  { key: "tax-soi-2027", date: "2027-03-17", what: "LLC: California Statement of Information due, $20 (within 90 days of filing Dec 17)", link: "https://bizfileonline.sos.ca.gov" },
  { key: "tax-llc-2027", date: "2027-04-15", what: "LLC: California annual LLC tax due, $800 (first one, from your notes)", link: "https://www.ftb.ca.gov/pay/index.asp" },
];

// Dates inside the next `days` days that are not marked done.
export function upcomingDates(today, done = {}, days = 14, list = BIZ_DATES) {
  const t = Date.parse(today + "T00:00:00Z"), end = t + days * 864e5;
  return list.filter((d) => !done[d.key] && Date.parse(d.date + "T00:00:00Z") <= end && Date.parse(d.date + "T00:00:00Z") >= t - 7 * 864e5)
    .map((d) => ({ ...d, days: Math.round((Date.parse(d.date + "T00:00:00Z") - t) / 864e5) }));
}

// Recurring bills: one charge each month starting at `from`. Returns every charge dated on or before `today` in `year`.
export function billCharges(bills, today, year) {
  const out = [];
  for (const b of bills || []) {
    if (!b.from || !(num(b.amount) > 0)) continue;
    const [fy, fm, fd] = b.from.split("-").map(Number);
    for (let y = fy, m = fm; ; m++) {
      if (m > 12) { m = 1; y++; }
      const day = Math.min(fd, 28);
      const date = y + "-" + String(m).padStart(2, "0") + "-" + String(day).padStart(2, "0");
      if (date > today || (b.to && date > b.to)) break;
      if (y === year) out.push({ date, what: b.what, amount: num(b.amount), cat: b.cat || "soft", bill: b.id });
      if (y > year) break;
    }
  }
  return out;
}

// The 4 numbers on the Money tab for one year.
export function yearMoney(book, stripe, today, year, usageByMonth = {}) {
  const inc = (book.income || []).filter((i) => clean(i.date).startsWith(String(year))).reduce((s, i) => s + num(i.amount), 0);
  const costs = (book.costs || []).filter((c) => clean(c.date).startsWith(String(year)));
  const bills = billCharges(book.bills, today, year);
  const rate = MILE_RATE[year] || 0;
  const miles = costs.reduce((s, c) => s + num(c.miles), 0) * rate;
  const hl = Object.keys(usageByMonth || {}).filter((k) => k.startsWith(String(year))).reduce((s, k) => s + num(usageByMonth[k]), 0);
  const logged = costs.filter((c) => c.cat !== "wallet").reduce((s, c) => s + num(c.amount), 0) + hl;
  const billTotal = bills.reduce((s, c) => s + c.amount, 0);
  const stripeIn = stripe && !stripe.error ? num(stripe.net) : 0;
  const fees = stripe && !stripe.error ? num(stripe.fees) : 0;
  const moneyIn = stripeIn + inc;
  const writeOffs = logged + billTotal + miles + fees;
  const profit = moneyIn - writeOffs;
  const pct = Math.max(0, Math.min(60, num(book.pct) || 25));
  const paid = (book.pays || []).filter((p) => clean(p.date).startsWith(String(year))).reduce((s, p) => s + num(p.amt), 0);
  const gross = Math.max(0, profit * pct / 100);
  return { year, moneyIn: r2(moneyIn), stripeIn: r2(stripeIn), usage: r2(hl), otherIn: r2(inc), writeOffs: r2(writeOffs), logged: r2(logged), bills: r2(billTotal), miles: r2(miles), fees: r2(fees), profit: r2(profit), pct, setAside: r2(gross), paid: r2(paid), stillToSave: r2(Math.max(0, gross - paid)) };
}

// Match a Stripe subscription row to a client by email (lowercase).
export function monthlyPrice(sub) {
  if (!sub) return 0;
  const a = num(sub.amount) / 100;
  return sub.interval === "year" ? a / 12 : a;
}

const strip = (s) => clean(s).toLowerCase().replace(/\b(llc|inc|co|corp|company|services?|the|and|&)\b/g, "").replace(/[^a-z0-9]/g, "");

// Find the HighLevel account for a client: Chris's saved pick first, else the same business name.
export function matchLocation(client, locations, map = {}) {
  const pick = map[client.id];
  if (pick) return (locations || []).find((l) => l.locationId === pick) || null;
  const want = strip(client.business || client.name);
  if (!want) return null;
  return (locations || []).find((l) => !/template|test|practice|rehearsal|^ardeon/i.test(l.locationName) && strip(l.locationName) === want) || null;
}

export function usageNow(loc, ym) {
  const m = loc && loc.months && loc.months[ym];
  return m ? { amount: r2(num(m.amount)), count: num(m.count) } : { amount: 0, count: 0 };
}

// Estimated profit for one client this month. `real` flags which parts are measured.
export function clientProfit({ price, usage, hasUsage, ghlShare, stripeFee }) {
  const billing = price * 0.007; // Stripe Billing 0.7% (Chris checked Dec 17)
  const costs = num(stripeFee) + billing + (hasUsage ? num(usage) : 0) + num(ghlShare);
  return { price: r2(price), stripeFee: r2(num(stripeFee) + billing), usage: hasUsage ? r2(num(usage)) : null, ghlShare: r2(num(ghlShare)), profit: r2(price - costs), usageIsReal: !!hasUsage };
}

export const todayPT = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(now);

const id = () => Math.random().toString(36).slice(2, 10);
// Apply one change to the book. Returns the new book or throws Error("bad").
export function applyAction(book, a) {
  const b = JSON.parse(JSON.stringify(book || emptyBook()));
  for (const k of Object.keys(emptyBook())) if (b[k] == null) b[k] = emptyBook()[k];
  const date = (v) => { const s = clean(v); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error("bad date"); return s; };
  const text = (v, n = 120) => clean(v).replace(/[<>]/g, "").slice(0, n);
  const amt = (v) => { const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1e6) throw new Error("bad amount"); return r2(n); };
  switch (a.action) {
    case "addCost": { const cat = CATS[a.cat] ? a.cat : "other"; b.costs.push({ id: id(), date: date(a.date), what: text(a.what), amount: amt(a.amount), cat, vendor: text(a.vendor, 60), note: text(a.note, 300), receipt: /^https:\/\//.test(clean(a.receipt)) ? clean(a.receipt).slice(0, 300) : "", miles: a.miles ? amt(a.miles) : 0 }); if (!b.costs.at(-1).what) throw new Error("bad what"); break; }
    case "delCost": b.costs = b.costs.filter((c) => c.id !== a.id); break;
    case "addIncome": b.income.push({ id: id(), date: date(a.date), what: text(a.what), amount: amt(a.amount) }); break;
    case "delIncome": b.income = b.income.filter((c) => c.id !== a.id); break;
    case "addPay": b.pays.push({ id: id(), date: date(a.date), who: ["IRS", "California"].includes(a.who) ? a.who : "Other", amt: amt(a.amt) }); break;
    case "delPay": b.pays = b.pays.filter((c) => c.id !== a.id); break;
    case "addBill": b.bills.push({ id: id(), what: text(a.what), amount: amt(a.amount), from: date(a.from), cat: CATS[a.cat] ? a.cat : "soft" }); if (!b.bills.at(-1).what) throw new Error("bad what"); break;
    case "stopBill": { const x = b.bills.find((c) => c.id === a.id); if (x) x.to = date(a.to); break; }
    case "editBill": { const x = b.bills.find((c) => c.id === a.id); if (!x) throw new Error("bad"); const w = text(a.what); if (!w) throw new Error("bad what"); x.what = w; x.amount = amt(a.amount); x.from = date(a.from); if (a.to) x.to = date(a.to); else delete x.to; break; }
    case "hideTest": { const i = clean(a.id); if (!/^[A-Za-z0-9]{6,40}$/.test(i)) throw new Error("bad id"); b.testIds = [...new Set([...(b.testIds || []), i])]; break; }
    case "showTest": b.testIds = (b.testIds || []).filter((x) => x !== clean(a.id)); break;
    case "delBill": b.bills = b.bills.filter((c) => c.id !== a.id); break;
    case "setPct": { const n = Number(a.pct); if (!(n >= 0 && n <= 60)) throw new Error("bad pct"); b.pct = n; break; }
    case "done": { const k = text(a.key, 40); if (!k) throw new Error("bad"); if (a.on === false) delete b.done[k]; else b.done[k] = clean(a.date) || "yes"; break; }
    case "mapClient": { const c = text(a.client, 40), l = text(a.location, 40); if (!/^[A-Za-z0-9]{6,40}$/.test(c)) throw new Error("bad"); if (l) b.ghlMap[c] = l; else delete b.ghlMap[c]; break; }
    case "aiNow": { const l = text(a.location, 40); if (!/^[A-Za-z0-9]{6,40}$/.test(l)) throw new Error("bad"); if (a.amount === "" || a.amount == null) delete b.aiNow[l]; else b.aiNow[l] = { amount: amt(a.amount), at: clean(a.date) || "" }; break; }
    case "addCosts": { // rows from a bank/card statement the person ticked: [{date,what,amount}], skips repeats
      let n = 0; const seen = new Set(b.costs.map((c) => c.date + "|" + num(c.amount).toFixed(2) + "|" + clean(c.what).toLowerCase()));
      for (const c of (a.rows || []).slice(0, 300)) { try { const row = { id: id(), date: date(c.date), what: text(c.what), amount: amt(c.amount), cat: "other", vendor: "", note: "From statement", receipt: "", miles: 0 }; if (!row.what) continue; const k = row.date + "|" + row.amount.toFixed(2) + "|" + row.what.toLowerCase(); if (seen.has(k)) continue; seen.add(k); b.costs.push(row); n++; } catch {} }
      void n; break; }
    case "import": { // one-time copy of old Hub rows: { costs: [...], bills: [...], done: {...} }
      if (b.costs.length || b.bills.length) throw new Error("already has data");
      for (const c of a.costs || []) { try { b.costs.push({ id: id(), date: date(c.date), what: text(c.what), amount: amt(c.amount), cat: CATS[c.cat] ? c.cat : "other", vendor: text(c.vendor, 60), note: text(c.note, 300), receipt: /^https:\/\//.test(clean(c.receipt)) ? clean(c.receipt).slice(0, 300) : "", miles: 0 }); } catch {} }
      for (const x of a.bills || []) { try { b.bills.push({ id: id(), what: text(x.what), amount: amt(x.amount), from: date(x.from), cat: CATS[x.cat] ? x.cat : "soft" }); } catch {} }
      break; }
    default: throw new Error("bad action");
  }
  return b;
}

// ---- Practice / test records are kept in HighLevel and Stripe but hidden on the owner page. ----
// Nothing personal lives in this code (the repo is public). A client is a test ONLY when: tag test-contact; or the contact id is in
// book.testIds (saved with the "hideTest" action from Chris's browser); or the business or name STARTS with "TEST " in capitals (his
// naming for practice shops). A normal shop name like "Practice Plumbing" or "Backflow Testing" is never hidden by its name.
export function isTestPerson(p = {}, ids = []) {
  if ((p.tags || []).includes("test-contact")) return true;
  if (p.id && ids.includes(p.id)) return true;
  return /^(TEST|DEMO)\b/.test(String(p.business || "").trim()) || /^(TEST|DEMO)\b/.test(String(p.name || "").trim());
}
// Account names only decide where usage money is listed (a named line or "Other accounts"), so the loose words are fine here.
const ACCOUNT_WORDS = /\b(test|tester|practice|rehearsal|demo|fake|template)\b/i;
export const isTestAccount = (name) => ACCOUNT_WORDS.test(String(name || ""));
