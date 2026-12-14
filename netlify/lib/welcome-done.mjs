// Remembers which paying clients already sent their welcome form, so the
// reminder emails stop and nobody gets nagged after they sent it.
// Stored in Netlify Blobs (free, same as the SEO scan limit). Keys:
//   cus:<Stripe customer id>, email:<lowercase email>, phone:<+1XXXXXXXXXX>

const clean = (v) => (v == null ? "" : String(v).trim());

export function phoneKey(raw) {
  const d = clean(raw).replace(/\D/g, "");
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d[0] === "1") return "+" + d;
  return "";
}

// Every key that could tie a form (or a payment) to one client.
export function doneKeys({ cus, email, phones = [] }) {
  const keys = [];
  if (/^cus_[A-Za-z0-9]+$/.test(clean(cus))) keys.push("cus:" + clean(cus));
  const e = clean(email).toLowerCase();
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) keys.push("email:" + e);
  for (const p of phones) { const k = phoneKey(p); if (k) keys.push("phone:" + k); }
  return [...new Set(keys)];
}

export async function openStore(name) {
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name, consistency: "strong" });
}

// store: anything with get(key, {type:"json"}) and setJSON(key, value) (Netlify Blobs store, or a fake in tests).
export async function markDone(store, keys, info) {
  const at = new Date().toISOString();
  for (const k of keys) {
    const old = (await store.get(k, { type: "json" })) || {};
    await store.setJSON(k, { first: old.first || at, last: at, count: (old.count || 0) + 1, ...info });
  }
}

export async function findDone(store, keys) {
  for (const k of keys) {
    const v = await store.get(k, { type: "json" });
    if (v) return { key: k, ...v };
  }
  return null;
}
