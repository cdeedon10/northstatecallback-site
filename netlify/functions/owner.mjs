// /api/owner: backs owner.html (Chris only). Header x-staff-key = Netlify env STAFF_KEY (same key as the staff page).
//   GET            -> every section at once; a section that fails comes back as { error } so the rest still show
//   POST {action}  -> save a cost, bill, tax payment, "done" tick, client-to-GHL-account pick (see lib/owner.mjs applyAction)
// Env: STAFF_KEY, GHL_TOKEN, STRIPE_KEY, GHL_AGENCY_TOKEN (read-only wallet.readonly key from agency Private Integrations, for per-client usage).
// Reads only: GHL (contacts, calendars, opportunities, wallet usage) and Stripe (subscriptions, charges). Nothing is sent or changed there.
import { checkStaff, rowFor } from "../lib/staff.mjs";
import { pageInfo } from "../lib/start-page.mjs";
import { openStore } from "../lib/welcome-done.mjs";
import { onboardInput, onboardNote, PLAN_TAGS, MANUAL_STEPS, REQ_TAG, phoneKey10 } from "../lib/onboard.mjs";
import { startSecret, startLink, doneTag, okTag, isClient } from "../lib/start-page.mjs";
import { emptyBook, applyAction, upcomingDates, yearMoney, billCharges, matchLocation, isTestPerson, isTestAccount, usageNow, clientProfit, monthlyPrice, todayPT, SALES_PIPELINE, SALES_STAGES, AI_LIMIT, CATS } from "../lib/owner.mjs";

export const config = { path: "/api/owner" };
const GHL = "https://services.leadconnectorhq.com";
const LOCATION = () => process.env.GHL_LOCATION_ID || "jj9haAB2A5ORnpbfcrlv";
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });
const mask = (e) => String((e && e.message) || e || "failed").replace(/Bearer\s+\S+/g, "").slice(0, 160);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// retry on 429 / 5xx with a short backoff (HighLevel rate-limits bursts)
async function retry(doFetch) {
  let res;
  for (let i = 0; i < 3; i++) {
    res = await doFetch();
    if (res.status !== 429 && res.status < 500) return res;
    await sleep(400 * (i + 1) * (i + 1));
  }
  return res;
}
// Keep good answers for a few minutes so quick tab reloads don't hit HighLevel/Stripe again; if a call fails later, show the last good answer.
const CACHE = new Map();
async function cached(key, ttlMs, fn) {
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v;
  if (hit && hit.p) return hit.p;
  const p = fn().then((v) => { CACHE.set(key, { at: Date.now(), v }); return v; }).catch((e) => { if (hit && hit.v) { CACHE.set(key, { at: Date.now() - ttlMs + 30000, v: hit.v }); return hit.v; } CACHE.delete(key); throw e; });
  CACHE.set(key, { ...(hit || {}), p, at: hit ? hit.at : 0 });
  return p.finally(() => { const c = CACHE.get(key); if (c) delete c.p; });
}
const friendly = (e, what) => { const m = String((e && e.message) || e || ""); return /429/.test(m) ? what + " is busy right now. Wait a minute and tap Refresh." : "Couldn't reach " + what + " right now. Tap Refresh to try again."; };

async function ghl(path, token = process.env.GHL_TOKEN, body, method) {
  const res = await retry(() => fetch(GHL + path, { method: method || (body ? "POST" : "GET"), headers: { Authorization: "Bearer " + token, Version: "2021-07-28", Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }));
  const t = await res.text();
  if (!res.ok) throw new Error(path.split("?")[0] + " " + res.status + " " + t.slice(0, 120));
  return t ? JSON.parse(t) : {};
}
async function stripe(path) {
  const res = await retry(() => fetch("https://api.stripe.com" + path, { headers: { Authorization: "Bearer " + process.env.STRIPE_KEY } }));
  const t = await res.text();
  if (!res.ok) throw new Error("Stripe " + path.split("?")[0] + " " + res.status + " " + (JSON.parse(t || "{}").error?.message || "").slice(0, 100));
  return JSON.parse(t);
}
async function stripeAll(path, max = 5) {
  const out = []; let after = "";
  for (let i = 0; i < max; i++) {
    const r = await stripe(path + (after ? "&starting_after=" + after : ""));
    out.push(...r.data); if (!r.has_more || !r.data.length) break; after = r.data.at(-1).id;
  }
  return out;
}

async function getSubs() {
  const subs = await stripeAll("/v1/subscriptions?status=all&limit=100&expand[]=data.customer");
  return subs.map((s) => {
    const it = s.items?.data?.[0], pr = it?.price || {};
    return { id: s.id, status: s.status, email: String(s.customer?.email || "").toLowerCase(), name: s.customer?.name || "", amount: pr.unit_amount || 0, interval: pr.recurring?.interval || "month", periodEnd: s.current_period_end || it?.current_period_end || 0, cancelling: !!(s.cancel_at_period_end || s.cancel_at), created: s.created };
  });
}
async function getYear(year) {
  const since = Math.floor(Date.UTC(year, 0, 1) / 1000);
  const ch = await stripeAll("/v1/charges?limit=100&created[gte]=" + since + "&expand[]=data.balance_transaction");
  let gross = 0, refunded = 0, fees = 0, n = 0; const byMonth = {};
  for (const c of ch) {
    if (!c.paid || c.status !== "succeeded") continue;
    n++; gross += c.amount; refunded += c.amount_refunded || 0; fees += c.balance_transaction?.fee || 0;
    const k = new Date(c.created * 1000 - 8 * 3600 * 1000).toISOString().slice(0, 7); const bm = (byMonth[k] ||= { in: 0, fee: 0 }); bm.in += (c.amount - (c.amount_refunded || 0)) / 100; bm.fee += (c.balance_transaction?.fee || 0) / 100;
  }
  // newest first: keep the first seen per email
  const seen = {}; for (const c of ch) { const e = String(c.billing_details?.email || c.receipt_email || "").toLowerCase(); if (e && !seen[e] && c.balance_transaction) seen[e] = (c.balance_transaction.fee || 0) / 100; }
  return { net: (gross - refunded) / 100, gross: gross / 100, refunded: refunded / 100, fees: fees / 100, charges: n, lastFee: seen, byMonth };
}
async function getClients() {
  const r = await ghl("/contacts/search", undefined, { locationId: LOCATION(), pageLimit: 100, filters: [{ field: "tags", operator: "eq", value: "client" }] });
  const cs = (r.contacts || []).sort((a, b) => Date.parse(b.dateAdded || 0) - Date.parse(a.dateAdded || 0)).slice(0, 60);
  const ms = await openStore("owner-mail").catch(() => null);
  return Promise.all(cs.map(async (ct) => {
    const row = { ...rowFor(ct, pageInfo(ct)), link: startSecret() ? startLink(startSecret(), ct.id) : "" };
    if (ms && row.built) { const rec = await ms.get("m-" + ct.id, { type: "json" }).catch(() => null); if (rec && rec.id) row.mail = rec.id; }
    return row;
  }));
}
async function getSales() {
  const L = LOCATION();
  const counts = await Promise.all(SALES_STAGES.map(async ([id, name]) => {
    const r = await ghl("/opportunities/search?location_id=" + L + "&pipeline_id=" + SALES_PIPELINE + "&pipeline_stage_id=" + id + "&limit=1");
    return { name, n: r.meta?.total ?? (r.opportunities || []).length };
  }));
  return { stages: counts };
}
async function getMeetings() {
  const L = LOCATION(), now = Date.now(), end = now + 14 * 864e5;
  const cal = await ghl("/calendars/?locationId=" + L);
  const list = (cal.calendars || []).filter((c) => c.isActive !== false).slice(0, 12);
  const names = Object.fromEntries(list.map((c) => [c.id, c.name]));
  const all = [];
  await Promise.all(list.map(async (c) => {
    try { const r = await ghl("/calendars/events?locationId=" + L + "&calendarId=" + c.id + "&startTime=" + now + "&endTime=" + end); all.push(...(r.events || []).map((e) => ({ title: e.title || "", start: e.startTime, status: e.appointmentStatus || e.status || "", cal: names[c.id] || "" }))); } catch {}
  }));
  return all.filter((e) => !/cancel|no.?show/i.test(e.status) && !isTestPerson({ name: e.title })).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).slice(0, 15);
}
// Practice accounts are not listed by name: their spend is folded into one "Other accounts" line (id "other", never offered for a client) so the month total still adds up.
function usageAccounts(locs, ym) {
  const real = [], rest = { id: "other", name: "Other accounts", amount: 0, last: 0 };
  for (const l of locs) {
    const u = usageNow(l, ym), row = { id: l.locationId, name: l.locationName, amount: u.amount, last: u.count };
    if (isTestAccount(l.locationName)) { rest.amount = Math.round((rest.amount + (u.amount || 0)) * 100) / 100; rest.last += u.count || 0; } else real.push(row);
  }
  return rest.amount > 0 ? [...real, rest] : real;
}
async function getUsage() {
  const t = process.env.GHL_AGENCY_TOKEN;
  if (!t) return { off: true };
  const r = await ghl("/wallet/usage-records/by-location?limit=100&sortBy=total&sortOrder=desc", t);
  const d = r.data || r;
  return { locations: d.locations || [] };
}


// ---- Start onboarding + tick a check (Clients tab). Every change is made by a button Chris presses. ----
async function findPaid(email, cell) {
  const { matchPayment } = await import("../lib/form-rescue.mjs");
  const { paidSessions } = await import("../lib/form-rescue-live.mjs");
  const sessions = await cached("paid", 2 * 60 * 1000, paidSessions);
  return matchPayment({ email: String(email || "").trim(), cell: cell || "" }, sessions);
}
const paidInfo = (s) => ({ found: true, amount: Math.round((s.amount_total || 0)) / 100, date: new Date((s.created || 0) * 1000).toISOString().slice(0, 10), name: String((s.customer_details && s.customer_details.name) || "").slice(0, 60) });
// Which plan each live Stripe payment link is for (from where it sends people after paying).
async function planByLink() {
  const { planFromRedirect } = await import("../lib/reminders.mjs");
  const out = {};
  for (const l of (await stripe("/v1/payment_links?limit=100")).data || []) {
    const pl = planFromRedirect(l.after_completion && l.after_completion.redirect && l.after_completion.redirect.url);
    if (pl) out[l.id] = pl.replace(/-yearly$/, "");
  }
  return out;
}
// Paid in the last 14 days, and no client row yet (no welcome form, not started): "Paid, form not sent".
async function getPaidNoForm(clients, hidden) {
  const { paidSessions } = await import("../lib/form-rescue-live.mjs");
  const sessions = await cached("paid", 2 * 60 * 1000, paidSessions), plans = await cached("plans", 10 * 60 * 1000, planByLink);
  const emails = new Set(clients.map((c) => String(c.email || "").toLowerCase()).filter(Boolean)), phones = new Set(clients.map((c) => phoneKey10(c.phone)).filter(Boolean));
  const cut = Date.now() / 1000 - 14 * 86400, out = [];
  for (const s of sessions) {
    const cd = s.customer_details || {}, plan = plans[s.payment_link];
    if (!plan || s.created < cut || !["paid", "no_payment_required"].includes(s.payment_status) || hidden.includes(s.id)) continue;
    const em = String(cd.email || "").toLowerCase(), ph = phoneKey10(cd.phone);
    if ((em && emails.has(em)) || (ph && phones.has(ph))) continue;
    out.push({ id: s.id, business: String(cd.business_name || "").slice(0, 80), name: String(cd.individual_name || cd.name || "").slice(0, 80), email: em, phone: ph, plan, amount: Math.round(s.amount_total || 0) / 100, date: new Date(s.created * 1000).toISOString().slice(0, 10) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
}
async function startFrom(i, s) {
  const token = process.env.GHL_TOKEN, L = LOCATION();
  const { saveClient } = await import("./submission-created.mjs");
  const when = new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " PT";
  const pi = paidInfo(s);
  const id = await saveClient(token, L, { locationId: L, firstName: i.first, lastName: i.last || undefined, email: i.email, phone: i.phone, companyName: i.shop, source: "Owner page" }, ["client", PLAN_TAGS[i.plan], REQ_TAG], onboardNote(i, "$" + pi.amount.toFixed(2) + " on " + pi.date, when));
  if (!id) return json({ error: "couldn't save" }, 502);
  CACHE.delete("clients");
  let fired = "";
  if (i.plan !== "website") { try { const { fireBuildLive } = await import("../lib/build-fire.mjs"); fired = await fireBuildLive(id, { email: i.email, cell: i.phone, "owner-name": i.owner, "business-name": i.shop }); } catch (e) { fired = "failed"; } }
  return json({ ok: true, id, fired, startLink: startSecret() ? startLink(startSecret(), id) : "" });
}
const MAIL_HOSTS = ["ardeonsystems.com", "www.ardeonsystems.com"];
async function onboardAction(b, req) {
  const token = process.env.GHL_TOKEN, L = LOCATION();
  if (b.action === "payCheck") {
    if (!String(b.email || "").includes("@") && !phoneKey10(b.cell)) return json({ found: false });
    const s = await findPaid(b.email, b.cell);
    return json(s ? paidInfo(s) : { found: false });
  }
  if (b.action === "onboard") {
    let i; try { i = onboardInput(b); } catch (e) { return json({ error: String(e.message) }, 400); }
    const s = await findPaid(i.email, i.phone);
    if (!s) return json({ error: "no payment" }, 402);
    return startFrom(i, s);
  }
  if (b.action === "onboardPaid") {
    // One tap on a "Paid, form not sent" row: everything comes from their Stripe checkout, nothing is typed.
    const { paidSessions } = await import("../lib/form-rescue-live.mjs");
    const s = (await cached("paid", 2 * 60 * 1000, paidSessions)).find((x) => x.id === String(b.session || ""));
    const plan = s && (await cached("plans", 10 * 60 * 1000, planByLink))[s.payment_link];
    if (!s || !plan || !["paid", "no_payment_required"].includes(s.payment_status)) return json({ error: "no payment" }, 402);
    const cd = s.customer_details || {};
    let i; try { i = onboardInput({ shop: cd.business_name || cd.name, owner: cd.individual_name || cd.name || cd.business_name, email: cd.email, cell: cd.phone, plan }); } catch (e) { return json({ error: String(e.message) }, 400); }
    return startFrom(i, s);
  }
  if (b.action === "testWake") { const { fireTest } = await import("../lib/build-fire.mjs"); return json(await fireTest()); }
  if (b.action === "hidePaid") {
    const st = await openStore("owner"), h = (await st.get("paidhide", { type: "json" }).catch(() => null)) || [];
    if (/^cs_[A-Za-z0-9_]{6,120}$/.test(String(b.session || "")) && !h.includes(b.session)) await st.setJSON("paidhide", [...h, b.session].slice(-100));
    return json({ ok: true });
  }
  if (b.action === "resendMail") {
    // Send the "account is ready, do your ID check" email again by hand. Only from the live site.
    if (!MAIL_HOSTS.includes(new URL(req.url).hostname)) return json({ error: "Emails only send from the live site." }, 400);
    const c = String(b.c || "");
    if (!/^[A-Za-z0-9]{6,40}$/.test(c)) return json({ error: "bad" }, 400);
    const r = await ghl("/contacts/" + c), ct = r.contact || r;
    if (!isClient(ct, L) || !pageInfo(ct).built) return json({ error: "not built" }, 400);
    const { sendOwnerMail } = await import("../lib/owner-mail.mjs");
    const { gmailSend } = await import("../lib/reminders-live.mjs");
    const res = await sendOwnerMail("id", c, { name: ct.firstName, business: ct.companyName, email: ct.email, link: startLink(startSecret(), c) + "&s=idcheck", tags: ct.tags }, { store: await openStore("owner-mail"), send: gmailSend, off: process.env.OWNER_MAIL_OFF === "yes", testTo: process.env.REMINDER_TEST_TO || "" }, true);
    CACHE.delete("clients");
    return json(res);
  }
  if (b.action === "tick") {
    const c = String(b.c || ""), step = String(b.step || "");
    if (!/^[A-Za-z0-9]{6,40}$/.test(c) || !MANUAL_STEPS.includes(step)) return json({ error: "bad" }, 400);
    const r = await ghl("/contacts/" + c);
    if (!isClient(r.contact || r, L)) return json({ error: "not a client" }, 404);
    await ghl("/contacts/" + c + "/tags", token, { tags: [doneTag(step), okTag(step)] }, b.state === "off" ? "DELETE" : "POST");
    CACHE.delete("clients");
    return json({ ok: true });
  }
  return null;
}

export default async (req) => {
  if (!checkStaff(req.headers.get("x-staff-key")) || !process.env.GHL_TOKEN) return json({ error: "no" }, 404);
  let store; try { store = await openStore("owner"); } catch { return json({ error: "storage" }, 503); }
  const book = (await store.get("book", { type: "json" }).catch(() => null)) || emptyBook();
  if (req.method === "POST") {
    let b; try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
    if (b && ["payCheck", "onboard", "onboardPaid", "hidePaid", "resendMail", "testWake", "tick"].includes(b.action)) {
      try { return (await onboardAction(b, req)) || json({ error: "bad" }, 400); }
      catch (e) { console.log("owner onboard failed:", mask(e)); return json({ error: friendly(e, "HighLevel or Stripe") }, 502); }
    }
    try { const nb = applyAction(book, b || {}); await store.setJSON("book", nb); return json({ ok: true, book: nb }); }
    catch (e) { return json({ error: String(e.message || "bad").slice(0, 60) }, 400); }
  }
  const today = todayPT(), year = Number(today.slice(0, 4)), ym = today.slice(0, 7);
  const settle = (what) => async (p) => { try { return await p; } catch (e) { console.log("owner part failed:", what, mask(e)); return { error: friendly(e, what) }; } };
  const T = 3 * 60 * 1000;
  const [clients, subs, yr, meetings, usage] = await Promise.all([settle("HighLevel")(cached("clients", T, getClients)), settle("Stripe")(cached("subs", T, getSubs)), settle("Stripe")(cached("year" + year, T, () => getYear(year))), settle("HighLevel")(cached("meetings", 5 * 60 * 1000, getMeetings)), settle("HighLevel")(cached("usage", 5 * 60 * 1000, getUsage))]);
  const sales = null; // the Sales tab was removed: no pipeline calls needed
  let paidNoForm = [];
  // Practice shops are hidden (kept in HighLevel and Stripe). Their emails are hidden from the Stripe-based lists too.
  const testIds = book.testIds || [], hiddenEmails = new Set();
  if (!clients.error) for (const c of clients) if (isTestPerson(c, testIds) && c.email) hiddenEmails.add(String(c.email).toLowerCase());
  if (!clients.error && process.env.STRIPE_KEY) {
    try { paidNoForm = await getPaidNoForm(clients, (await store.get("paidhide", { type: "json" }).catch(() => null)) || []); }
    catch (e) { console.log("owner paid list failed:", mask(e)); paidNoForm = { error: friendly(e, "Stripe") }; }
    if (Array.isArray(paidNoForm)) paidNoForm = paidNoForm.filter((x) => !hiddenEmails.has(x.email) && !isTestPerson({ name: x.name, business: x.business }));
  }

  // Join: client row + Stripe sub (by email) + GHL account (pick or same name) + real usage
  const locs = usage.locations || [];
  let rows = [];
  if (!clients.error) {
    rows = clients.filter((c) => !isTestPerson(c, testIds)).map((c) => {
      const sub = subs.error ? null : subs.find((s) => s.email && s.email === String(c.email || "").toLowerCase() && s.status !== "incomplete_expired") || null;
      const loc = usage.locations ? matchLocation(c, locs, book.ghlMap) : null;
      const u = loc ? usageNow(loc, ym) : null;
      const price = monthlyPrice(sub);
      const fee = yr.error ? 0 : yr.lastFee[String(c.email || "").toLowerCase()] || (price ? price * 0.029 + 0.3 : 0);
      const prof = price ? clientProfit({ price, usage: u ? u.amount : 0, hasUsage: !!u, ghlShare: 0, stripeFee: fee }) : null;
      return { ...c, sub: sub && { status: sub.status, price: Math.round(price * 100) / 100, interval: sub.interval, next: sub.periodEnd, cancelling: sub.cancelling }, loc: loc && { id: loc.locationId, name: loc.locationName }, usage: u, aiNow: loc ? book.aiNow[loc.locationId] || null : null, profit: prof };
    });
  }
  const paying = rows.filter((r) => r.sub && ["active", "trialing", "past_due"].includes(r.sub.status));
  // GHL plan is shared across all accounts: split evenly over paying clients (estimate, set on the bills list)
  const ghlBill = (book.bills || []).find((b) => /highlevel|ghl/i.test(b.what));
  const share = ghlBill && paying.length ? Number(ghlBill.amount) / paying.length : 0;
  for (const r of paying) if (r.profit) { r.profit.ghlShare = Math.round(share * 100) / 100; r.profit.profit = Math.round((r.profit.profit - share) * 100) / 100; }

  const usageByMonth = {};
  for (const l of locs) for (const k of Object.keys(l.months || {})) usageByMonth[k] = Math.round(((usageByMonth[k] || 0) + Number(l.months[k].amount || 0)) * 100) / 100;
  const money = yearMoney(book, yr, today, year, usage.error || usage.off ? {} : usageByMonth);
  const bills = billCharges(book.bills, today, year);
  const needs = [];
  if (!subs.error) for (const s of subs.filter((x) => !hiddenEmails.has(x.email) && !isTestPerson({ name: x.name }))) {
    if (["past_due", "unpaid"].includes(s.status)) needs.push({ kind: "card", text: (s.name || s.email) + ": card failed", link: "https://dashboard.stripe.com/subscriptions/" + s.id });
    else if (s.cancelling && s.status === "active") needs.push({ kind: "cancel", text: (s.name || s.email) + " is cancelling. Start the shut-down steps.", link: "https://dashboard.stripe.com/subscriptions/" + s.id });
  }
  for (const r of rows) { const open = r.steps.filter((s) => !s.done && !s.locked).length; if (open || !r.built) needs.push({ kind: "setup", text: (r.business || r.name) + ": setup not finished" + (r.built ? "" : " (account not built)"), id: r.id }); }
  for (const r of rows) if (r.usage && r.usage.amount >= 100) needs.push({ kind: "usage", text: (r.business || r.name) + ": $" + r.usage.amount.toFixed(2) + " spent in GHL this month. Check the AI limit ($" + AI_LIMIT + ")." });
  const dates = upcomingDates(today, book.done, 14);
  const allDates = upcomingDates(today, book.done, 400).slice(0, 14);
  return json({ today, ym, hiddenTests: clients.error ? 0 : clients.length - rows.length, paidNoForm, clients: clients.error ? clients : rows, subs: subs.error ? subs : undefined, stripe: yr.error ? yr : { net: yr.net, fees: yr.fees, charges: yr.charges, byMonth: Object.fromEntries(Object.entries(yr.byMonth || {}).map(([k, v]) => [k, { in: Math.round(v.in * 100) / 100, fee: Math.round(v.fee * 100) / 100 }])) }, sales, meetings, usage: usage.error ? usage : usage.off ? { off: true } : { ok: true, accounts: usageAccounts(locs, ym) }, needs, dates, allDates, money, usageByMonth: usage.error || usage.off ? {} : usageByMonth, book: { costs: [...book.costs].sort((a, b) => b.date.localeCompare(a.date)), billList: book.bills, billCharges: bills, income: book.income, pays: book.pays, pct: book.pct, done: book.done, ghlMap: book.ghlMap }, cats: CATS, aiLimit: AI_LIMIT });
};
