// Runs on Netlify each time a form is sent. HighLevel is closed (Dec 31 2026), so this now just
// emails every form to ardeonsystems@gmail.com through Gmail (needs the GMAIL_APP_PASSWORD env var).
// Netlify also keeps each submission in Forms. The SEO scan log is skipped (it is only a counter).
const TO = "ardeonsystems@gmail.com";
const SKIP = new Set(["seo-scan-log"]);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

export default async (req) => {
  let payload;
  try { ({ payload } = await req.json()); } catch { return new Response("bad", { status: 400 }); }
  const form = payload && payload.form_name;
  if (!form || SKIP.has(form)) return new Response("skipped");
  const data = payload.data || {};
  const rows = Object.entries(data).filter(([k, v]) => !["form-name", "bot-field", "company-site", "ip", "user_agent", "referrer"].includes(k) && String(v ?? "").trim() !== "");
  const text = "New form: " + form + "\n\n" + rows.map(([k, v]) => k + ": " + v).join("\n");
  const html = "<h3>New form: " + esc(form) + "</h3><table cellpadding=\"4\">" + rows.map(([k, v]) => "<tr><td><b>" + esc(k) + "</b></td><td>" + esc(v).replace(/\n/g, "<br>") + "</td></tr>").join("") + "</table>";
  const pass = String(process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!pass) { console.log("form email not sent: GMAIL_APP_PASSWORD not set"); return new Response("no mail key", { status: 500 }); }
  const user = process.env.GMAIL_USER || "ardeonsystems@gmail.com";
  const nodemailer = (await import("nodemailer")).default;
  const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  const replyTo = data.email && /^\S+@\S+\.\S+$/.test(String(data.email)) ? String(data.email) : undefined;
  await t.sendMail({ from: { name: "Ardeon website", address: user }, to: TO, replyTo, subject: "Website form: " + form + (data.name ? " - " + data.name : data.business ? " - " + data.business : ""), text, html });
  console.log("form emailed: " + form);
  return new Response("ok");
};

// HighLevel closed: old helpers other files still import. They stop with a clear message.
const closed = async () => { throw new Error("HighLevel is closed"); };
export const welcomeToGhl = closed, saveClient = closed, findWelcomeContact = closed;
