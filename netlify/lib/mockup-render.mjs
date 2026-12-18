// Draws an instant sample website from a shop's Google listing (see netlify/functions/mockup.mjs).
// render(d, page) -> full HTML. d = shop data (below), page = "" for home or a service key.
// d: { slug, name, phone, tel, town, state, address, area, rating, count, hours[], reviews[], photos[], mapsUri, trade }
//   photos[]: { src, author, authorUri }   reviews[]: { name, uri, rating, text, when }
// Every value from Google is escaped before it joins the page.
import { trade as getTrade, STEPS, faqs } from "./mockup-trades.mjs";

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const okUrl = (u) => (/^https:\/\//.test(String(u || "")) ? String(u) : "");
const an = (w) => (/^[aeiou]/i.test(w) ? "an " : "a ") + w;
const stars = (n) => { const r = Math.round(Number(n) || 0); return "★★★★★".slice(0, r) + "☆☆☆☆☆".slice(0, 5 - r); };

const ICON = {
  phone: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
};

function css(accent) {
  return `:root{--a:${accent};--bg:#0b0d10;--s1:#12151a;--s2:#181c22;--ln:rgba(255,255,255,.09);--tx:#eef1f4;--mu:#a9b0ba;--r:14px}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:84px}
body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.6 Manrope,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
img{display:block;max-width:100%}a{color:inherit}
.w{width:min(1180px,100% - 40px);margin-inline:auto}
h1,h2,h3{font-weight:800;line-height:1.08;letter-spacing:-.02em;margin:0}
h2{font-size:clamp(30px,4.2vw,48px)}
.eb{font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--a)}
.eb::before{content:"[ "}.eb::after{content:" ]"}
.mu{color:var(--mu)}
.btn{display:inline-flex;align-items:center;gap:8px;border-radius:10px;padding:13px 20px;font-weight:700;font-size:15px;text-decoration:none;border:1px solid var(--ln);background:rgba(255,255,255,.04);color:var(--tx);cursor:pointer;transition:transform .2s,background .2s}
.btn:hover{transform:translateY(-1px);background:rgba(255,255,255,.08)}
.btn.p{background:var(--a);border-color:var(--a);color:#0b0d10}
.btn.p:hover{filter:brightness(1.08)}
.sbar{background:#000;color:#cfd4da;font-size:13px;text-align:center;padding:7px 12px}
.sbar a{color:var(--a)}
header{position:sticky;top:0;z-index:20;background:rgba(11,13,16,.82);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid transparent;transition:border-color .2s}
header.sc{border-bottom-color:var(--ln)}
.hd{display:flex;align-items:center;gap:20px;height:70px}
.logo{font-weight:800;font-size:19px;letter-spacing:-.01em;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:42vw}
.logo i{font-style:normal;color:var(--a)}
nav.m{display:flex;gap:26px;margin-left:auto;font-size:15px;font-weight:600}
nav.m a{text-decoration:none;color:var(--mu)}nav.m a:hover{color:var(--tx)}
.hr{display:flex;gap:10px;align-items:center}
.hr .tel{text-decoration:none;font-weight:700;display:flex;gap:6px;align-items:center}
.hero{position:relative;min-height:min(92vh,820px);display:flex;align-items:center;overflow:hidden;isolation:isolate}
.hero .bg{position:absolute;inset:0;z-index:-2;width:100%;height:100%;object-fit:cover;transform:scale(1.04);animation:kb 14s ease-out forwards}
@keyframes kb{to{transform:scale(1)}}
.hero::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,rgba(8,10,13,.94) 0%,rgba(8,10,13,.78) 45%,rgba(8,10,13,.45) 100%),linear-gradient(0deg,var(--bg) 0%,transparent 30%)}
.hg{display:grid;grid-template-columns:1.15fr .85fr;gap:48px;align-items:center;padding-block:64px}
.hero h1{font-size:clamp(42px,6.4vw,84px);margin:14px 0 16px;text-transform:uppercase;letter-spacing:-.025em}
.hero .lead{font-size:clamp(17px,1.6vw,20px);color:#d5dae0;max-width:540px;margin:0 0 22px}
.chip{display:inline-flex;gap:8px;align-items:center;border:1px solid var(--ln);background:rgba(0,0,0,.35);border-radius:999px;padding:7px 14px;font-size:14px;font-weight:600;margin-bottom:22px}
.chip b{color:#f8c84a;letter-spacing:1px}
.ctas{display:flex;flex-wrap:wrap;gap:12px}
.card{background:rgba(18,21,26,.9);border:1px solid var(--ln);border-radius:18px;padding:26px;box-shadow:0 30px 80px -30px rgba(0,0,0,.8)}
.card h2{font-size:26px;margin-bottom:4px}
form .g{display:grid;grid-template-columns:1fr 1fr;gap:12px}
label{display:grid;gap:5px;font-size:13px;font-weight:700;color:#cfd4da;margin-top:12px}
input,select,textarea{font:inherit;font-size:15px;color:var(--tx);background:#0b0d10;border:1px solid var(--ln);border-radius:10px;padding:11px 12px;width:100%}
input:focus,select:focus,textarea:focus{outline:2px solid var(--a);outline-offset:0;border-color:transparent}
textarea{min-height:84px;resize:vertical}
.cb{display:flex;gap:9px;align-items:flex-start;font-weight:500;color:var(--mu);font-size:12px;line-height:1.45}
.cb input{width:16px;height:16px;margin-top:2px;flex:none}
form .btn{width:100%;justify-content:center;margin-top:16px}
.fmsg{font-size:13px;color:var(--a);margin-top:10px;min-height:1em}
section{padding-block:96px}
.ab{display:grid;grid-template-columns:1fr 1fr;gap:64px;align-items:center}
.col{position:relative;aspect-ratio:1/1}
.col img{position:absolute;object-fit:cover;border-radius:var(--r);border:1px solid var(--ln)}
.col .a1{inset:0 18% 14% 0;width:82%;height:86%}
.col .a2{right:0;bottom:0;width:46%;height:46%;box-shadow:0 20px 50px -10px rgba(0,0,0,.8)}
.ab h2{margin:12px 0 18px}
.ab blockquote{margin:24px 0;padding:4px 0 4px 18px;border-left:3px solid var(--a);font-style:italic;color:#d5dae0}
.ab blockquote cite{display:block;font-style:normal;font-size:14px;color:var(--mu);margin-top:8px}
.stats{display:flex;gap:36px;margin-top:28px;flex-wrap:wrap}
.stats b{display:block;font-size:34px;font-weight:800;line-height:1}
.stats span{font-size:13px;color:var(--mu);text-transform:uppercase;letter-spacing:.1em}
.sh{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-bottom:34px;flex-wrap:wrap}
.sh p{margin:0;max-width:420px}
.sv{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.sc2{display:block;text-decoration:none;background:var(--s1);border:1px solid var(--ln);border-radius:var(--r);overflow:hidden;transition:transform .25s,border-color .25s}
.sc2:hover{transform:translateY(-3px);border-color:color-mix(in srgb,var(--a) 50%,transparent)}
.sc2 .im{aspect-ratio:16/10;overflow:hidden;background:linear-gradient(135deg,var(--s2),color-mix(in srgb,var(--a) 25%,var(--s1)))}
.sc2 .im img{width:100%;height:100%;object-fit:cover;transition:transform .5s}
.sc2:hover .im img{transform:scale(1.05)}
.sc2 .tx{padding:18px 20px 20px}
.sc2 h3{font-size:19px;display:flex;justify-content:space-between;gap:10px;align-items:center}
.sc2 h3 svg{color:var(--a);flex:none}
.sc2 p{margin:8px 0 0;color:var(--mu);font-size:15px}
.hw{background:var(--s1);border-block:1px solid var(--ln);text-align:center}
.hw h2{margin:10px 0 52px}
.st{display:grid;grid-template-columns:repeat(4,1fr);gap:28px;position:relative}
.st::before{content:"";position:absolute;top:27px;left:12%;right:12%;height:1px;background:var(--ln)}
.st div{position:relative}
.st .n{width:56px;height:56px;margin:0 auto 18px;border-radius:50%;display:grid;place-items:center;background:var(--bg);border:1px solid var(--ln);font-weight:800;color:var(--a)}
.st h3{font-size:18px;margin-bottom:8px}
.st p{margin:0;color:var(--mu);font-size:15px}
.rv{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.rc{background:var(--s1);border:1px solid var(--ln);border-radius:var(--r);padding:24px;display:flex;flex-direction:column;gap:12px}
.rc .s{color:#f8c84a;letter-spacing:2px}
.rc p{margin:0;color:#d5dae0;display:-webkit-box;-webkit-line-clamp:7;-webkit-box-orient:vertical;overflow:hidden}
.rc .who{margin-top:auto;font-size:14px;font-weight:700}
.rc .who a{text-decoration:none}.rc .who span{display:block;font-weight:500;color:var(--mu);font-size:13px}
.more{margin-top:26px;display:inline-flex;gap:8px;align-items:center;color:var(--a);font-weight:700;text-decoration:none}
.fq{display:grid;grid-template-columns:1fr 1fr;gap:56px;align-items:start}
details{border-bottom:1px solid var(--ln);padding:18px 0}
summary{cursor:pointer;list-style:none;font-weight:700;font-size:17px;display:flex;justify-content:space-between;gap:16px}
summary::-webkit-details-marker{display:none}
summary::after{content:"+";color:var(--a);font-size:22px;line-height:1}
details[open] summary::after{content:"–"}
details p{margin:10px 0 0;color:var(--mu)}
.map{border-radius:var(--r);overflow:hidden;border:1px solid var(--ln);background:var(--s1)}
.map iframe{display:block;width:100%;height:380px;border:0;filter:grayscale(.3) contrast(1.05)}
.map .mt{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 18px;flex-wrap:wrap}
.cta{position:relative;overflow:hidden;isolation:isolate;text-align:center}
.cta img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.cta::before{content:"";position:absolute;inset:0;z-index:-1;background:rgba(8,10,13,.82)}
.cta h2{margin-bottom:14px}.cta .ctas{justify-content:center;margin-top:26px}
footer{border-top:1px solid var(--ln);padding:56px 0 110px;font-size:14px;color:var(--mu)}
.ft{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:36px}
footer h3{color:var(--tx);font-size:16px;margin-bottom:12px}
footer ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
footer .cr{margin-top:36px;padding-top:20px;border-top:1px solid var(--ln);font-size:12px;line-height:1.7}
footer .cr a{color:var(--mu)}
.mb{display:none}
.own{background:#05070a;border-top:3px solid #2dd4bf;padding:72px 0 120px;text-align:center}
.own .eb{color:#2dd4bf}.own h2{margin:12px auto 14px;max-width:720px}.own p{color:var(--mu);max-width:620px;margin:0 auto}
.own video{display:block;width:min(820px,100%);aspect-ratio:16/9;margin:30px auto 26px;border-radius:var(--r);border:1px solid var(--ln);background:#000}
.own .ctas{justify-content:center}.own .btn.go{background:#2dd4bf;border-color:#2dd4bf;color:#05070a}
.own small{display:block;margin-top:18px;color:var(--mu);font-size:13px}
.sbar .wv{margin-left:6px;white-space:nowrap}
.rv0{opacity:0;transform:translateY(18px);transition:opacity .7s,transform .7s}
.rv0.in{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.rv0{opacity:1;transform:none;transition:none}.hero .bg{animation:none;transform:none}html{scroll-behavior:auto}}
.sp{padding-block:72px 40px}
.sp .hg{padding-block:40px 64px}
.ol{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.ol a{border:1px solid var(--ln);border-radius:999px;padding:8px 14px;text-decoration:none;font-size:14px;font-weight:600}
.ol a:hover{border-color:var(--a)}
@media (max-width:980px){nav.m{display:none}.hg,.ab,.fq{grid-template-columns:1fr}.sv,.rv{grid-template-columns:1fr 1fr}.st{grid-template-columns:1fr 1fr;row-gap:40px}.st::before{display:none}.ft{grid-template-columns:1fr 1fr}.hr .tel span{display:none}.hero{min-height:0}.hg{padding-block:44px 56px;gap:30px}.col{max-width:520px}}
@media (max-width:620px){.w{width:calc(100% - 32px)}section{padding-block:68px}.sv,.rv,.ft{grid-template-columns:1fr}.st{grid-template-columns:1fr}.hr .btn{display:none}.card{padding:20px}form .g{grid-template-columns:1fr}.hero h1{font-size:clamp(36px,11vw,52px)}
.mb{display:grid;grid-template-columns:1fr 1fr;gap:10px;position:fixed;left:0;right:0;bottom:0;z-index:30;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:rgba(11,13,16,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid var(--ln)}
.mb .btn{justify-content:center;padding:12px}}`;
}

const JS = `(()=>{const ow=document.getElementById("ardeon"),mb=document.querySelector(".mb");if(ow&&mb&&"IntersectionObserver"in window)new IntersectionObserver(es=>{mb.style.display=es[0].isIntersecting?"none":""}).observe(ow);
const h=document.querySelector("header");const f=()=>h.classList.toggle("sc",scrollY>8);f();addEventListener("scroll",f,{passive:true});
document.querySelectorAll("form[data-s]").forEach(x=>x.addEventListener("submit",e=>{e.preventDefault();x.querySelector(".fmsg").textContent="This is a sample. On your real site, this request lands in your phone app and your email."}));
if(matchMedia("(prefers-reduced-motion:reduce)").matches||!("IntersectionObserver"in window)){document.querySelectorAll(".rv0").forEach(e=>e.classList.add("in"));return}
const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");o.unobserve(e.target)}}),{rootMargin:"0px 0px -8% 0px"});
document.querySelectorAll(".rv0").forEach(e=>o.observe(e))})()`;

function photo(d, i) { const p = d.photos || []; return p.length ? p[i % p.length] : null; }
function img(p, cls, alt, w, eager) {
  if (!p) return "";
  return `<img class="${cls}" src="${esc(p.src)}${p.src.includes("?") ? "&" : "?"}w=${w}" alt="${esc(p.stock && alt ? "Example photo" : alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

function form(d, t, pick) {
  const opts = t.services.map((s) => `<option${s[0] === pick ? " selected" : ""}>${esc(s[1])}</option>`).join("") + "<option>Something else</option>";
  return `<div class="card rv0" id="quote"><h2>Get a quote</h2><p class="mu" style="margin:0;font-size:14px">Tell us about the job. We'll get back to you.</p>
<form data-s><div class="g"><label>Name<input name="name" autocomplete="name" required></label><label>Phone<input name="phone" type="tel" autocomplete="tel" required></label></div>
<label>Email<input name="email" type="email" autocomplete="email"></label>
<label>Service needed<select name="service"><option value="">Pick one</option>${opts}</select></label>
<label>Tell us what's going on<textarea name="msg"></textarea></label>
<label class="cb"><input type="checkbox" name="ok"> It's OK to text me about my request. Message and data rates may apply. Reply STOP to opt out.</label>
<button class="btn p" type="submit">Send my request ${ICON.arrow}</button><div class="fmsg" role="status"></div></form></div>`;
}

function head(d, t, title, desc) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#0b0d10">
<link rel="preconnect" href="https://lh3.googleusercontent.com">${d.stock ? '<link rel="preconnect" href="https://images.unsplash.com">' : ""}<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap">
<style>${css(t.accent)}</style></head><body>`;
}

function top(d, t, home) {
  const base = "/mockup/" + d.slug;
  const L = (h) => (home ? h : base + "/" + h);
  return `<div class="sbar">Free sample website for ${esc(d.name)}, made by <a href="https://ardeonsystems.com" target="_blank" rel="noopener">Ardeon Systems</a>. Not live yet. Services and wording are examples until you tell us yours${d.stock ? ((d.photos || []).some((x) => !x.stock) ? ", and some photos are" : ", and the photos are") + " stock examples until we have yours" : ""}. <a class="wv" href="#ardeon">See how to make it live &darr;</a></div>
<header><div class="w hd"><a class="logo" href="${base}">${esc(d.name)}</a>
<nav class="m" aria-label="Main"><a href="${L("#services")}">Services</a><a href="${L("#how")}">How it works</a>${d.reviews.length ? `<a href="${L("#reviews")}">Reviews</a>` : ""}<a href="${L("#faq")}">FAQ</a><a href="${L("#area")}">Service area</a></nav>
<div class="hr">${d.phone ? `<a class="tel" href="tel:${esc(d.tel)}">${ICON.phone}<span>${esc(d.phone)}</span></a>` : ""}<a class="btn p" href="#quote">Get a quote</a></div></div></header>`;
}

function reviewsBlock(d) {
  if (!d.reviews.length) return "";
  const cards = d.reviews.slice(0, 3).map((r) => `<div class="rc rv0"><div class="s" aria-label="${r.rating} out of 5 stars">${stars(r.rating)}</div><p>${esc(r.text)}</p>
<div class="who">${okUrl(r.uri) ? `<a href="${esc(r.uri)}" target="_blank" rel="noopener">${esc(r.name)}</a>` : esc(r.name)}<span>${esc(r.when)} on Google</span></div></div>`).join("");
  return `<section id="reviews"><div class="w"><div class="sh rv0"><div><div class="eb">Reviews</div><h2 style="margin-top:12px">What customers say</h2></div>
${d.count ? `<p class="mu">${esc(d.rating ? d.rating.toFixed(1) : "")} stars from ${d.count} review${d.count === 1 ? "" : "s"} on Google.</p>` : ""}</div>
<div class="rv">${cards}</div>${okUrl(d.mapsUri) ? `<a class="more" href="${esc(d.mapsUri)}" target="_blank" rel="noopener">See all reviews on Google Maps ${ICON.arrow}</a>` : ""}</div></section>`;
}

// Ardeon's part of the sample, below the shop's footer: the Growth video and the Start button.
// Only the owner who asked for the sample sees this page, so this is the sales step (Alex Smiles' "VSL" idea).
function ownerPanel(d) {
  return `<section class="own" id="ardeon"><div class="w"><div class="eb">For the owner of ${esc(d.name)}</div>
<h2>Want this site live and bringing you more qualified jobs?</h2>
<p>Watch this 2-minute video. It shows what you get with the Growth plan: this website, more Google reviews, and all your customers in one app on your phone.</p>
<video controls playsinline preload="none" poster="/media/growth-poster.jpg"><source src="/media/growth.mp4" type="video/mp4"><track kind="captions" src="/media/growth-captions.vtt" srclang="en" label="English">Your browser can't play this video. <a href="/media/growth.mp4">Open the video</a>.</video>
<div class="ctas"><a class="btn go" href="/agreement.html?plan=growth">Start my website ${ICON.arrow}</a><a class="btn" href="sms:+15302486884">Text Chris a question</a></div>
<small>Growth plan: $297 a month, website included. No setup fee. Cancel with 30 days' notice.</small></div></section>`;
}

function ctaFoot(d, t) {
  const p = photo(d, 1);
  const credits = [...new Map((d.photos || []).filter((x) => x.author).map((x) => [x.author, x])).values()].slice(0, 8)
    .map((x) => (okUrl(x.authorUri) ? `<a href="${esc(x.authorUri)}" target="_blank" rel="noopener">${esc(x.author)}</a>` : esc(x.author))).join(", ");
  const hours = (d.hours || []).map((h) => `<li>${esc(h)}</li>`).join("");
  return `<section class="cta">${img(p, "", "", 1600)}<div class="w rv0"><div class="eb">Ready when you are</div><h2 style="margin-top:12px">Need ${esc(an(t.noun))}?</h2>
<p class="mu" style="max-width:520px;margin:0 auto">Call us or send a request and we'll get back to you.</p>
<div class="ctas">${d.phone ? `<a class="btn p" href="tel:${esc(d.tel)}">${ICON.phone} Call ${esc(d.phone)}</a>` : ""}<a class="btn" href="#quote">Get a quote</a></div></div></section>
<footer><div class="w"><div class="ft"><div><h3>${esc(d.name)}</h3><p style="margin:0 0 8px">${esc(t.label)} in ${esc(d.town)}${d.state ? ", " + esc(d.state) : ""} and the towns around it.</p>
${d.phone ? `<p style="margin:0"><a href="tel:${esc(d.tel)}">${esc(d.phone)}</a></p>` : ""}</div>
<div><h3>Services</h3><ul>${t.services.map((s) => `<li><a href="/mockup/${esc(d.slug)}/${s[0]}">${esc(s[1])}</a></li>`).join("")}</ul></div>
<div><h3>Hours</h3><ul>${hours || "<li>Call for hours</li>"}</ul></div></div>
<div class="cr">Business info${(d.photos || []).some((x) => !x.stock) ? ", photos" : ""} and reviews from Google Maps.${credits ? " Photos by " + credits + "." : ""}${d.stock ? ' Example photos from <a href="https://unsplash.com" target="_blank" rel="noopener">Unsplash</a>, not this business\'s work.' : ""}<br>Sample website made by <a href="https://ardeonsystems.com" target="_blank" rel="noopener">Ardeon Systems</a> for ${esc(d.name)}. Not the business's live website.</div></div></footer>
${ownerPanel(d)}
<div class="mb">${d.phone ? `<a class="btn" href="tel:${esc(d.tel)}">${ICON.phone} Call</a>` : ""}<a class="btn p" href="#quote"${d.phone ? "" : ' style="grid-column:1/-1"'}>Get a quote</a></div>
<script>${JS}</script></body></html>`;
}

export function render(d, page = "") {
  d = { reviews: [], photos: [], hours: [], ...d };
  const t = getTrade(d.trade);
  const town = d.town || "your area";
  const svc = page ? t.services.find((s) => s[0] === page) : null;
  const rating = d.rating && d.count ? `<div class="chip"><b>${stars(d.rating)}</b> ${esc(d.rating.toFixed(1))} · ${d.count} Google review${d.count === 1 ? "" : "s"}</div>` : "";
  const call = d.phone ? `<a class="btn p" href="tel:${esc(d.tel)}">${ICON.phone} Call ${esc(d.phone)}</a>` : "";
  const svcCards = (skip) => t.services.filter((s) => s[0] !== skip).map((s, i) => {
    const p = photo(d, i + 2);
    return `<a class="sc2 rv0" href="/mockup/${esc(d.slug)}/${s[0]}"><div class="im">${img(p, "", s[1], 800)}</div><div class="tx"><h3>${esc(s[1])} ${ICON.arrow}</h3><p>${esc(s[2])}</p></div></a>`;
  }).join("");
  const steps = `<section class="hw" id="how"><div class="w"><div class="eb rv0">How it works</div><h2 class="rv0">From your call to a finished job</h2><div class="st">${STEPS.map((s, i) => `<div class="rv0"><div class="n">0${i + 1}</div><h3>${esc(s[0])}</h3><p>${esc(s[1])}</p></div>`).join("")}</div></div></section>`;

  if (svc) {
    const p = photo(d, t.services.indexOf(svc) + 2);
    return head(d, t, `${svc[1]} in ${town} | ${d.name}`, `${svc[1]} from ${d.name} in ${town}. ${svc[2]}`) + top(d, t, false) +
      `<section class="hero">${img(p, "bg", "", 1600, true)}<div class="w hg"><div><div class="eb">${esc(t.label)} · ${esc(town)}</div><h1>${esc(svc[1])}</h1>
<p class="lead">${esc(svc[2])} ${esc(d.name)} works in ${esc(town)} and the towns around it.</p>${rating}<div class="ctas">${call}<a class="btn" href="#quote">Get a quote</a></div></div>${form(d, t, svc[0])}</div></section>
<section><div class="w ab"><div class="rv0"><div class="eb">${esc(svc[1])}</div><h2 style="margin:12px 0 18px">What to expect</h2>
<p class="mu">Tell us what's going on with a quick call or the request form. We'll ask a few questions, go over your options with you, and set a time that works.</p>
<div class="ol">${t.services.filter((s) => s !== svc).map((s) => `<a href="/mockup/${esc(d.slug)}/${s[0]}">${esc(s[1])}</a>`).join("")}</div></div>
<div class="col rv0">${img(photo(d, 0), "a1", "", 900)}${img(photo(d, 1), "a2", "", 600)}</div></div></section>` +
      steps + reviewsBlock(d) + ctaFoot(d, t);
  }

  const top1 = d.reviews.find((r) => r.rating >= 5 && r.text && r.text.length > 40 && r.text.length < 320);
  const faq = faqs(t, town).map((q) => `<details><summary>${esc(q[0])}</summary><p>${esc(q[1])}</p></details>`).join("");
  const mapQ = encodeURIComponent(d.address || [d.town, d.state].filter(Boolean).join(", "));
  return head(d, t, `${d.name} | ${t.label} in ${town}${d.state ? ", " + d.state : ""}`, `${d.name}: ${t.pitch.replace("{town}", town)}`) + top(d, t, true) +
    `<section class="hero">${img(photo(d, 0), "bg", "", 1600, true)}<div class="w hg"><div><div class="eb">${esc(t.label)} · ${esc(town)}${d.state ? ", " + esc(d.state) : ""}</div><h1${d.name.length > 26 ? ' style="font-size:clamp(34px,4.8vw,64px)"' : ""}>${esc(d.name)}</h1>
<p class="lead">${esc(t.pitch.replace("{town}", town))}</p>${rating}<div class="ctas">${call}<a class="btn" href="#services">Our services</a></div></div>${form(d, t, "")}</div></section>
<section id="about"><div class="w ab"><div class="col rv0">${img(photo(d, 1), "a1", "Our work", 900)}${img(photo(d, 2), "a2", "Our work", 600)}</div>
<div class="rv0"><div class="eb">Your ${esc(town)} ${esc(t.noun)}</div><h2>Good work starts with a call</h2>
<p class="mu">We're ${esc(d.name)}, ${esc(an(t.noun))} working in ${esc(town)} and the towns around it. Call, or send a request, and we'll get back to you.</p>
${top1 ? `<blockquote>"${esc(top1.text)}"<cite>${esc(top1.name)}, Google review</cite></blockquote>` : ""}
${d.count ? `<div class="stats"><div><b>${esc(d.rating.toFixed(1))}</b><span>Star rating</span></div><div><b>${d.count}</b><span>Google reviews</span></div></div>` : ""}</div></div></section>
<section id="services" style="padding-top:20px"><div class="w"><div class="sh rv0"><div><div class="eb">What we do</div><h2 style="margin-top:12px">${esc(t.label)} services</h2></div><p class="mu">${esc(t.pitch.replace("{town}", town))}</p></div><div class="sv">${svcCards("")}</div></div></section>` +
    steps + reviewsBlock(d) +
    `<section id="faq"><div class="w fq"><div class="rv0"><div class="eb">Questions</div><h2 style="margin:12px 0 18px">Good to know</h2>${faq}</div>
<div class="rv0" id="area"><div class="eb">Service area</div><h2 style="margin:12px 0 18px">${esc(town)} and nearby</h2><div class="map"><iframe title="Map of ${esc(town)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${mapQ}&z=11&output=embed"></iframe>
<div class="mt"><span style="display:flex;gap:8px;align-items:center">${ICON.pin} ${esc(d.area || town)}</span>${okUrl(d.mapsUri) ? `<a class="btn" href="${esc(d.mapsUri)}" target="_blank" rel="noopener">Open in Google Maps</a>` : ""}</div></div></div></div></section>` +
    ctaFoot(d, t);
}
