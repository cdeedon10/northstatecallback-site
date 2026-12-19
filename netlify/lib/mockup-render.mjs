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
  clip: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M9 4h6v3H9zM9 5H6v16h12V5h-3M9 12h6M9 16h4"/></svg>',
  cal: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/></svg>',
  ok: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l2.6 2.5L16 9.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
};

function css(accent) {
  return `:root{--a:${accent};--bg:#12161c;--s1:#1a1f27;--s2:#212731;--ln:rgba(255,255,255,.1);--tx:#f3f5f7;--mu:#a3abb5;--r:8px}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:84px}
body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.6 "Inter Tight",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
img{display:block;max-width:100%}a{color:inherit}
.w{width:min(1240px,100% - 48px);margin-inline:auto}
h1,h2,h3{font-weight:700;line-height:1.02;letter-spacing:-.035em;margin:0}
h2{font-size:clamp(32px,4.6vw,58px)}
.eb{font-size:12px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:var(--tx);opacity:.78}
.eb::before{content:"[ ";color:var(--a)}.eb::after{content:" ]";color:var(--a)}
.mu{color:var(--mu)}
.btn{display:inline-flex;align-items:center;gap:9px;border-radius:var(--r);padding:14px 22px;font-weight:600;font-size:15px;text-decoration:none;border:1px solid rgba(255,255,255,.3);background:rgba(14,18,23,.7);color:var(--tx);cursor:pointer;transition:transform .2s,background .2s,border-color .2s}
.btn:hover{transform:translateY(-1px);background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.4)}
.btn.p{background:var(--a);border-color:var(--a);color:#0a0c0f}
.btn.p:hover{filter:brightness(1.08)}
.up{text-transform:uppercase;letter-spacing:.08em;font-size:13px}
.sbar{position:relative;z-index:21;background:#000;color:#cfd4da;font-size:13px;text-align:center;padding:7px 12px}
.sbar a{color:var(--a)}
.bd{position:fixed;inset:0;z-index:-3;background:#0b0e12}
.bd img{width:100%;height:100%;object-fit:cover;transform:scale(1.06);animation:kb 16s ease-out forwards}
.bd::after{content:"";position:absolute;inset:0;background:radial-gradient(120% 90% at 70% 30%,rgba(14,18,23,.05),rgba(14,18,23,.6) 75%),linear-gradient(90deg,rgba(14,18,23,.94) 0,rgba(14,18,23,.9) 34%,rgba(14,18,23,.55) 58%,rgba(14,18,23,.12) 100%)}
@keyframes kb{to{transform:scale(1)}}
header{position:sticky;top:0;z-index:20;background:linear-gradient(rgba(9,11,14,.7),rgba(9,11,14,0));transition:background .3s,border-color .3s;border-bottom:1px solid transparent}
header.sc{background:rgba(9,11,14,.88);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom-color:var(--ln)}
.hd{display:flex;align-items:center;gap:24px;height:78px}
.logo{font-weight:800;font-size:20px;letter-spacing:-.03em;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:34vw}
nav.m{display:flex;gap:34px;margin-inline:auto;font-size:15.5px;font-weight:600}
nav.m a{text-decoration:none;color:#e6e9ed;position:relative}
nav.m a::after{content:"";position:absolute;left:0;right:0;bottom:-6px;height:2px;background:var(--a);transform:scaleX(0);transition:transform .25s}
nav.m a:hover::after{transform:scaleX(1)}
.hr{display:flex;gap:18px;align-items:center}
.hr .tel{text-decoration:none;font-weight:600;display:flex;gap:7px;align-items:center;white-space:nowrap}
.hero{position:relative;display:flex;flex-direction:column;justify-content:center;padding-block:0 8px}
.pills{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 20px}
.pills a{font-size:14px;font-weight:600;text-decoration:none;padding:8px 14px;border-radius:999px;background:rgba(14,18,23,.8);border:1px solid rgba(255,255,255,.28);transition:background .2s}
.pills a:hover{background:rgba(255,255,255,.18)}
.facts{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.14);border-radius:12px;overflow:hidden;margin-bottom:40px}
.facts>*{display:flex;gap:14px;align-items:center;padding:18px 20px;background:rgba(14,18,23,.78);text-decoration:none}
.facts .fi{flex:none;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:var(--a);color:#0a0c0f}
.facts small{display:block;font-size:11.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#c3c9d0}
.facts b{display:block;font-size:16px;font-weight:700;line-height:1.3}
.hero.sp{min-height:0}
.hg{display:grid;grid-template-columns:1.2fr .8fr;gap:64px;align-items:center;padding-block:40px 32px}
.hero h1,.hero .tg,.hero .lead,.chip{text-shadow:0 2px 18px rgba(0,0,0,.65),0 1px 3px rgba(0,0,0,.6)}
.hero h1{font-size:clamp(44px,6vw,88px);line-height:.94;letter-spacing:-.045em;font-weight:700}
.hero .tg{margin:16px 0 16px;font-size:13px;font-weight:700;letter-spacing:.24em;text-transform:uppercase;color:#fff}
.hero .lead{font-size:clamp(17px,1.5vw,20px);line-height:1.5;font-weight:500;color:#fff;max-width:560px;margin:0 0 20px}
.chip{display:inline-flex;gap:10px;align-items:center;font-size:14px;font-weight:600;margin-bottom:22px;color:#e6e9ed}
.chip b{color:#f8c84a;letter-spacing:2px;font-size:15px}
.ctas{display:flex;flex-wrap:wrap;gap:12px}
.card{background:rgba(14,18,23,.86);border:1px solid var(--ln);border-radius:12px;padding:24px 26px;box-shadow:0 40px 90px -30px rgba(0,0,0,.9)}
.card h2{font-size:30px;margin-bottom:6px}
form .g{display:grid;grid-template-columns:1fr 1fr;gap:12px}
label{display:grid;gap:5px;font-size:13px;font-weight:600;color:#d5d9de;margin-top:10px}
input,select,textarea{font:inherit;font-size:15px;color:var(--tx);background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.16);border-radius:6px;padding:10px 12px;width:100%}
select option{background:#101318}
input:focus,select:focus,textarea:focus{outline:2px solid var(--a);outline-offset:0;border-color:transparent}
textarea{min-height:64px;resize:vertical}
.cb{display:flex;gap:9px;align-items:flex-start;font-weight:500;color:var(--mu);font-size:12px;line-height:1.45}
.cb input{width:16px;height:16px;margin-top:2px;flex:none}
form .btn{width:100%;justify-content:center;margin-top:14px}
.fmsg{font-size:13px;color:var(--a);margin-top:10px;min-height:1em}
section{padding-block:110px}
.dim{background:linear-gradient(rgba(18,22,28,0),rgba(18,22,28,.66) 240px,rgba(18,22,28,.66) calc(100% - 260px),var(--bg))}
.solid{background:var(--bg)}
.ab{display:grid;grid-template-columns:1.05fr .95fr;gap:72px;align-items:center}
.col{position:relative;aspect-ratio:5/4}
.col img{position:absolute;object-fit:cover;border-radius:10px}
.col .a1{left:0;top:6%;width:76%;height:88%;box-shadow:0 30px 70px -20px rgba(0,0,0,.8)}
.col .a2,.col .a3{width:36%;border:5px solid #f3f5f7;box-shadow:0 24px 50px -12px rgba(0,0,0,.85)}
.col .a2{right:2%;top:0;height:42%;transform:rotate(2deg)}
.col .a3{right:6%;bottom:0;height:44%;transform:rotate(-2deg)}
.ab h2{margin:16px 0 24px}
.ab .say{margin:0;padding:2px 0 2px 22px;border-left:2px solid rgba(255,255,255,.35);font-style:italic;font-size:19px;line-height:1.55;color:#e2e6ea}
.ab blockquote{margin:24px 0 0;color:var(--mu);font-size:15.5px}
.ab blockquote cite{display:block;font-style:normal;font-size:13px;margin-top:6px;letter-spacing:.04em}
.stats{display:flex;gap:48px;margin-top:34px;padding-top:28px;border-top:1px solid var(--ln);flex-wrap:wrap}
.stats b{display:block;font-size:56px;font-weight:300;letter-spacing:-.04em;line-height:1}
.stats span{display:block;margin-top:8px;font-size:12px;font-weight:600;color:#d5d9de;text-transform:uppercase;letter-spacing:.14em}
.sh{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-bottom:40px;flex-wrap:wrap}
.sh h2{margin-top:14px}
.sh p{margin:0;max-width:420px;color:#d5d9de}
.sv{display:grid;grid-template-columns:repeat(3,1fr);gap:28px 22px}
.sc2{display:block;text-decoration:none}
.sc2 .im{aspect-ratio:16/10;overflow:hidden;border-radius:10px;background:var(--s2)}
.sc2 .im img{width:100%;height:100%;object-fit:cover;transition:transform .6s cubic-bezier(.2,.7,.2,1)}
.sc2:hover .im img{transform:scale(1.05)}
.sc2 h3{font-size:23px;letter-spacing:-.025em;display:flex;justify-content:space-between;gap:10px;align-items:center;padding:18px 2px 14px;border-bottom:1px solid var(--ln)}
.sc2 h3 span{background:linear-gradient(currentColor,currentColor) 0 100%/0 2px no-repeat;transition:background-size .3s}
.sc2:hover h3 span{background-size:100% 2px}
.sc2 h3 svg{flex:none;transition:transform .25s}.sc2:hover h3 svg{transform:translateX(4px)}
.sc2 p{margin:12px 2px 0;color:var(--mu);font-size:15px}
.hw{text-align:center}
.hw h2{margin:16px 0 64px}
.st{display:grid;grid-template-columns:repeat(4,1fr);gap:32px;position:relative}
.st::before{content:"";position:absolute;top:28px;left:12.5%;right:12.5%;height:1px;background:rgba(255,255,255,.16)}
.st>div{position:relative}
.st .ic{width:56px;height:56px;margin:0 auto 20px;border-radius:50%;display:grid;place-items:center;background:#1c2128;border:1px solid rgba(255,255,255,.14);color:#e9ecef;position:relative}
.st .k{font-size:11.5px;font-weight:700;letter-spacing:.22em;color:var(--mu);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.st h3{font-size:21px;margin:8px 0 10px}
.st p{margin:0 auto;color:var(--mu);font-size:15px;max-width:240px}
.st .gh{position:absolute;left:0;right:0;top:100px;font-size:130px;font-weight:800;line-height:1;color:rgba(255,255,255,.028);z-index:-1;letter-spacing:-.05em;pointer-events:none}
.st>div{isolation:isolate}
.rv{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.rc{position:relative;background:var(--s1);border:1px solid var(--ln);border-radius:12px;padding:30px 28px 26px;display:flex;flex-direction:column;gap:14px}
.rc::before{content:"\\201C";position:absolute;right:22px;top:4px;font-size:84px;line-height:1;color:rgba(255,255,255,.07);font-weight:800}
.rc .s{color:#f8c84a;letter-spacing:3px}
.rc p{margin:0;color:#dde1e6;font-size:16px;display:-webkit-box;-webkit-line-clamp:7;-webkit-box-orient:vertical;overflow:hidden}
.rc .who{margin-top:auto;padding-top:14px;border-top:1px solid var(--ln);font-size:14px;font-weight:700}
.rc .who a{text-decoration:none}.rc .who span{display:block;font-weight:500;color:var(--mu);font-size:13px}
.more{margin-top:30px;display:inline-flex;gap:8px;align-items:center;font-weight:600;text-decoration:none;border-bottom:1px solid currentColor;padding-bottom:3px}
.lt{--tx:#0d1014;--mu:#4d5560;--ln:rgba(13,16,20,.12);background:#eceef1;color:var(--tx)}
.lt .eb{color:#0d1014}
.fq{display:grid;grid-template-columns:1fr 1fr;gap:64px;align-items:start}
details{border-bottom:1px solid var(--ln);padding:20px 0}
summary{cursor:pointer;list-style:none;font-weight:600;font-size:18px;letter-spacing:-.01em;display:flex;justify-content:space-between;gap:16px}
summary::-webkit-details-marker{display:none}
summary::after{content:"";flex:none;width:9px;height:9px;margin-top:6px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);transition:transform .25s;opacity:.6}
details[open] summary::after{transform:rotate(-135deg)}
details p{margin:12px 0 0;color:var(--mu)}
.map{position:relative;border-radius:16px;overflow:hidden;background:#dfe2e6;box-shadow:0 30px 60px -30px rgba(13,16,20,.35)}
.map iframe{display:block;width:100%;height:420px;border:0}
.map .mt{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 20px;flex-wrap:wrap;background:#fff;font-weight:600}
.lt .btn{color:#0d1014;border-color:rgba(13,16,20,.2);background:transparent}
.lt .btn:hover{background:rgba(13,16,20,.05)}
.cta{position:relative;overflow:hidden;isolation:isolate;text-align:center;padding-block:130px}
.cta img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.cta::before{content:"";position:absolute;inset:0;z-index:-1;background:rgba(9,11,14,.8)}
.cta h2{margin:16px 0 14px;font-size:clamp(36px,5.4vw,72px)}.cta .ctas{justify-content:center;margin-top:30px}
footer{background:var(--bg);border-top:1px solid var(--ln);padding:64px 0 110px;font-size:14px;color:var(--mu)}
.ft{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:40px}
footer h3{color:var(--tx);font-size:17px;margin-bottom:14px}
footer ul{list-style:none;margin:0;padding:0;display:grid;gap:7px}
footer a{text-decoration:none}footer a:hover{color:var(--tx)}
footer .cr{margin-top:40px;padding-top:22px;border-top:1px solid var(--ln);font-size:12px;line-height:1.7}
footer .cr a{color:var(--mu);text-decoration:underline}
.fp{opacity:0;pointer-events:none;transition:opacity .3s,transform .2s;position:fixed;left:20px;bottom:20px;z-index:25;display:flex;gap:9px;align-items:center;padding:11px 18px;border-radius:999px;background:rgba(22,26,32,.88);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-weight:600;font-size:14.5px;text-decoration:none;box-shadow:0 14px 34px -10px rgba(0,0,0,.7);transition:transform .2s}
.fp:hover{transform:translateY(-2px)}.fp.on{opacity:1;pointer-events:auto}
.mb{display:none}
.own{background:#05070a;border-top:3px solid #2dd4bf;padding:72px 0 120px;text-align:center}
.own .eb{color:#2dd4bf;opacity:1}.own .eb::before,.own .eb::after{color:#2dd4bf}.own h2{margin:14px auto 14px;max-width:760px;font-size:clamp(30px,4vw,46px)}.own p{color:var(--mu);max-width:620px;margin:0 auto}
.own video{display:block;width:min(820px,100%);aspect-ratio:16/9;margin:30px auto 26px;border-radius:12px;border:1px solid var(--ln);background:#000}
.own .ctas{justify-content:center}.own .btn.go{background:#2dd4bf;border-color:#2dd4bf;color:#05070a}
.own small{display:block;margin-top:18px;color:var(--mu);font-size:13px}
.sbar .wv{margin-left:6px;white-space:nowrap}
.rv0{opacity:0;transform:translateY(22px);transition:opacity .8s cubic-bezier(.2,.7,.2,1),transform .8s cubic-bezier(.2,.7,.2,1)}
.rv0.in{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.rv0{opacity:1;transform:none;transition:none}.bd img{animation:none;transform:none}html{scroll-behavior:auto}}
.ol{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
.ol a{border:1px solid var(--ln);border-radius:999px;padding:8px 15px;text-decoration:none;font-size:14px;font-weight:600}
.ol a:hover{border-color:var(--a)}
@media (max-width:1100px){nav.m{gap:22px;font-size:14.5px}.hr .tel span{display:none}}
@media (max-width:980px){.facts{grid-template-columns:1fr 1fr}nav.m{display:none}.hg,.ab,.fq{grid-template-columns:1fr}.sv,.rv{grid-template-columns:1fr 1fr}.st{grid-template-columns:1fr 1fr;row-gap:48px}.st::before{display:none}.ft{grid-template-columns:1fr 1fr}.hero{min-height:0}.hg{padding-block:48px 40px;gap:36px}.col{max-width:560px}.hr{margin-left:auto}}
@media (max-width:620px){.bd::after{background:linear-gradient(rgba(14,18,23,.74),rgba(14,18,23,.9))}.dim{background:rgba(14,18,23,.9)}.hero .lead,.hero .tg,.chip,.ab .say,.sh p{color:#fff}.mu{color:#c4cad2}.pills a{background:rgba(14,18,23,.85);border-color:rgba(255,255,255,.3)}.btn{background:rgba(14,18,23,.9)}.btn.p{background:var(--a)}.facts>*{background:#141920}.card{background:#141920}.rc,.sc2 p{color:#d5dae0}.sc2 p{color:#c4cad2}.st p{color:#c4cad2}
.pills a:nth-child(n+5){display:none}.facts>*{padding:14px}.facts .fi{width:36px;height:36px}.facts b{font-size:14.5px}.facts small{font-size:10.5px}.w{width:calc(100% - 36px)}section{padding-block:76px}.sv,.rv,.ft{grid-template-columns:1fr}.st{grid-template-columns:1fr}.st .gh{display:none}.hr .btn{display:none}.card{padding:22px}form .g{grid-template-columns:1fr}.hero h1{font-size:clamp(40px,12.5vw,60px)}.hd{height:64px}.logo{max-width:70vw;font-size:18px}.stats{gap:32px}.stats b{font-size:44px}.map iframe{height:320px}.fp{display:none}
.col .a2,.col .a3{border-width:3px}
.mb{display:grid;grid-template-columns:1fr 1fr;gap:10px;position:fixed;left:0;right:0;bottom:0;z-index:30;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:rgba(9,11,14,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid var(--ln)}
.mb .btn{justify-content:center;padding:13px}}`;
}

const JS = `(()=>{const ow=document.getElementById("ardeon"),mb=document.querySelector(".mb");if(ow&&mb&&"IntersectionObserver"in window)new IntersectionObserver(es=>{mb.style.display=es[0].isIntersecting?"none":""}).observe(ow);
const h=document.querySelector("header"),fp=document.querySelector(".fp");const f=()=>{h.classList.toggle("sc",scrollY>8);fp&&fp.classList.toggle("on",scrollY>innerHeight*.8)};f();addEventListener("scroll",f,{passive:true});
document.querySelectorAll("form[data-s]").forEach(x=>x.addEventListener("submit",e=>{e.preventDefault();x.querySelector(".fmsg").textContent="This is a sample. On your real site, this request lands in your phone app and your email."}));
if(matchMedia("(prefers-reduced-motion:reduce)").matches||!("IntersectionObserver"in window)){document.querySelectorAll(".rv0").forEach(e=>e.classList.add("in"));return}
const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");o.unobserve(e.target)}}),{rootMargin:"0px 0px -8% 0px"});
document.querySelectorAll(".rv0").forEach(e=>o.observe(e))})()`;

function photo(d, i) { const p = d.photos || []; return p.length ? p[i % p.length] : null; }
function img(p, cls, alt, w, eager) {
  if (!p) return "";
  return `<img class="${cls}" src="${esc(p.src)}${p.src.includes("?") ? "&" : "?"}w=${w}" alt="${esc(p.stock && alt ? "Example photo" : alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

// Quick facts bar under the hero: only things Google gave us (phone, today's hours, area, rating).
function todayHours(d) {
  const day = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "America/Los_Angeles" }).format(new Date());
  const h = (d.hours || []).find((x) => x.startsWith(day + ":"));
  return h ? h.slice(day.length + 1).trim().replace(/:00/g, "") : "";
}
function facts(d, town) {
  const fi = (icon) => `<span class="fi">${icon}</span>`;
  const today = todayHours(d);
  const items = [
    d.phone ? `<a href="tel:${esc(d.tel)}">${fi(ICON.phone)}<span><small>Call us</small><b>${esc(d.phone)}</b></span></a>` : `<a href="#quote">${fi(ICON.phone)}<span><small>Reach us</small><b>Send a request</b></span></a>`,
    `<div>${fi(ICON.clock)}<span><small>Hours today</small><b>${esc(today || "Call for hours")}</b></span></div>`,
    `<a href="#area">${fi(ICON.pin)}<span><small>Service area</small><b>${esc(town)} and nearby</b></span></a>`,
    d.rating && d.count ? `<a href="#reviews">${fi(ICON.star)}<span><small>Google rating</small><b>${esc(d.rating.toFixed(1))} stars, ${d.count} review${d.count === 1 ? "" : "s"}</b></span></a>` : `<a href="#quote">${fi(ICON.arrow)}<span><small>Get a quote</small><b>Send a request</b></span></a>`,
  ];
  return `<div class="w facts">${items.join("")}</div>`;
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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300;400;500;600;700;800&display=swap">
<style>${css(t.accent)}</style></head><body>`;
}

function top(d, t, home, bg) {
  const base = "/mockup/" + d.slug;
  const L = (h) => (home ? h : base + "/" + h);
  return `<div class="bd">${img(bg, "", "", 1800, true)}</div><div class="sbar">Free sample website for ${esc(d.name)}, made by <a href="https://ardeonsystems.com" target="_blank" rel="noopener">Ardeon Systems</a>. Not live yet. Services and wording are examples until you tell us yours${d.stock ? ((d.photos || []).some((x) => !x.stock) ? ", and some photos are" : ", and the photos are") + " stock examples until we have yours" : ""}. <a class="wv" href="#ardeon">See how to make it live &darr;</a></div>
<header><div class="w hd"><a class="logo" href="${base}">${esc(d.name)}</a>
<nav class="m" aria-label="Main"><a href="${L("#services")}">Services</a><a href="${L("#how")}">How it works</a>${d.reviews.length ? `<a href="${L("#reviews")}">Reviews</a>` : ""}<a href="${L("#faq")}">FAQ</a><a href="${L("#area")}">Service area</a></nav>
<div class="hr">${d.phone ? `<a class="tel" href="tel:${esc(d.tel)}">${ICON.phone}<span>${esc(d.phone)}</span></a>` : ""}<a class="btn p up" href="#quote">Get a quote</a></div></div></header>`;
}

function reviewsBlock(d) {
  if (!d.reviews.length) return "";
  const cards = d.reviews.slice(0, 3).map((r) => `<div class="rc rv0"><div class="s" aria-label="${r.rating} out of 5 stars">${stars(r.rating)}</div><p>${esc(r.text)}</p>
<div class="who">${okUrl(r.uri) ? `<a href="${esc(r.uri)}" target="_blank" rel="noopener">${esc(r.name)}</a>` : esc(r.name)}<span>${esc(r.when)} on Google</span></div></div>`).join("");
  return `<section id="reviews" class="solid"><div class="w"><div class="sh rv0"><div><div class="eb">Reviews</div><h2>What customers say</h2></div>
${d.count ? `<p>${esc(d.rating ? d.rating.toFixed(1) : "")} stars from ${d.count} review${d.count === 1 ? "" : "s"} on Google.</p>` : ""}</div>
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
  return `<section class="cta">${img(p, "", "", 1600)}<div class="w rv0"><div class="eb">Ready when you are</div><h2>Need ${esc(an(t.noun))}?</h2>
<p class="mu" style="max-width:520px;margin:0 auto">Call us or send a request and we'll get back to you.</p>
<div class="ctas">${d.phone ? `<a class="btn p" href="tel:${esc(d.tel)}">${ICON.phone} Call ${esc(d.phone)}</a>` : ""}<a class="btn" href="#quote">Get a quote</a></div></div></section>
<footer><div class="w"><div class="ft"><div><h3>${esc(d.name)}</h3><p style="margin:0 0 8px">${esc(t.label)} in ${esc(d.town)}${d.state ? ", " + esc(d.state) : ""} and the towns around it.</p>
${d.phone ? `<p style="margin:0"><a href="tel:${esc(d.tel)}">${esc(d.phone)}</a></p>` : ""}</div>
<div><h3>Services</h3><ul>${t.services.map((s) => `<li><a href="/mockup/${esc(d.slug)}/${s[0]}">${esc(s[1])}</a></li>`).join("")}</ul></div>
<div><h3>Hours</h3><ul>${hours || "<li>Call for hours</li>"}</ul></div></div>
<div class="cr">Business info${(d.photos || []).some((x) => !x.stock) ? ", photos" : ""} and reviews from Google Maps.${credits ? " Photos by " + credits + "." : ""}${d.stock ? ' Example photos from <a href="https://unsplash.com" target="_blank" rel="noopener">Unsplash</a>, not this business\'s work.' : ""}<br>Sample website made by <a href="https://ardeonsystems.com" target="_blank" rel="noopener">Ardeon Systems</a> for ${esc(d.name)}. Not the business's live website.</div></div></footer>
${ownerPanel(d)}
${d.phone ? `<a class="fp" href="tel:${esc(d.tel)}">${ICON.phone} ${esc(d.phone)}</a>` : ""}<div class="mb">${d.phone ? `<a class="btn" href="tel:${esc(d.tel)}">${ICON.phone} Call</a>` : ""}<a class="btn p" href="#quote"${d.phone ? "" : ' style="grid-column:1/-1"'}>Get a quote</a></div>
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
    const p = photo(d, i + 4);
    return `<a class="sc2 rv0" href="/mockup/${esc(d.slug)}/${s[0]}"><div class="im">${img(p, "", s[1], 800)}</div><h3><span>${esc(s[1])}</span> ${ICON.arrow}</h3><p>${esc(s[2])}</p></a>`;
  }).join("");
  const SI = [ICON.phone, ICON.clip, ICON.cal, ICON.ok];
  const steps = `<section class="hw solid" id="how"><div class="w"><div class="eb rv0">How it works</div><h2 class="rv0">From your call to a finished job</h2><div class="st">${STEPS.map((s, i) => `<div class="rv0"><div class="ic">${SI[i].replace(/width="\d+" height="\d+"/, 'width="22" height="22"')}</div><div class="k">STEP 0${i + 1}</div><h3>${esc(s[0])}</h3><p>${esc(s[1])}</p><div class="gh" aria-hidden="true">0${i + 1}</div></div>`).join("")}</div></div></section>`;

  if (svc) {
    const p = photo(d, t.services.indexOf(svc) + 4);
    return head(d, t, `${svc[1]} in ${town} | ${d.name}`, `${svc[1]} from ${d.name} in ${town}. ${svc[2]}`) + top(d, t, false, p) +
      `<section class="hero sp"><div class="w hg"><div><h1>${esc(svc[1])}</h1><div class="tg">${esc(d.name)} · ${esc(town)}</div>
<p class="lead">${esc(svc[2])} ${esc(d.name)} works in ${esc(town)} and the towns around it.</p>${rating}<div class="ctas">${call}<a class="btn" href="#quote">Get a quote</a></div></div>${form(d, t, svc[0])}</div></section>
<section class="dim"><div class="w ab"><div class="rv0"><div class="eb">${esc(svc[1])}</div><h2>What to expect</h2>
<p class="mu">Tell us what's going on with a quick call or the request form. We'll ask a few questions, go over your options with you, and set a time that works.</p>
<div class="ol">${t.services.filter((s) => s !== svc).map((s) => `<a href="/mockup/${esc(d.slug)}/${s[0]}">${esc(s[1])}</a>`).join("")}</div></div>
<div class="col rv0">${img(photo(d, 0), "a1", "", 1000)}${img(photo(d, 1), "a2", "", 500)}${img(photo(d, 3), "a3", "", 500)}</div></div></section>` +
      steps + reviewsBlock(d) + ctaFoot(d, t);
  }

  const top1 = d.reviews.find((r) => r.rating >= 5 && r.text && r.text.length > 40 && r.text.length < 320);
  const faq = faqs(t, town).map((q) => `<details><summary>${esc(q[0])}</summary><p>${esc(q[1])}</p></details>`).join("");
  const mapQ = encodeURIComponent(d.address || [d.town, d.state].filter(Boolean).join(", "));
  return head(d, t, `${d.name} | ${t.label} in ${town}${d.state ? ", " + d.state : ""}`, `${d.name}: ${t.pitch.replace("{town}", town)}`) + top(d, t, true, photo(d, 0)) +
    `<section class="hero"><div class="w hg"><div><h1${d.name.length > 26 ? ' style="font-size:clamp(38px,5.4vw,76px)"' : ""}>${esc(d.name)}</h1><div class="tg">${esc(t.label)} in ${esc(town)}${d.state ? ", " + esc(d.state) : ""}</div>
<p class="lead">${esc(t.pitch.replace("{town}", town))}</p><div class="pills">${t.services.map((s) => `<a href="/mockup/${esc(d.slug)}/${s[0]}">${esc(s[1])}</a>`).join("")}</div>${rating}<div class="ctas">${call}<a class="btn" href="#services">Our services</a></div></div>${form(d, t, "")}</div>${facts(d, town)}</section>
<div class="dim"><section id="about"><div class="w ab"><div class="col rv0">${img(photo(d, 1), "a1", "Our work", 1000)}${img(photo(d, 2), "a2", "Our work", 500)}${img(photo(d, 3), "a3", "Our work", 500)}</div>
<div class="rv0"><div class="eb">Your ${esc(town)} ${esc(t.noun)}</div><h2>Good work starts with a call</h2>
<p class="say">We're ${esc(d.name)}, ${esc(an(t.noun))} working in ${esc(town)} and the towns around it. Call, or send a request, and we'll get back to you.</p>
${top1 ? `<blockquote>"${esc(top1.text)}"<cite>${esc(top1.name)}, Google review</cite></blockquote>` : ""}
${d.count >= 5 ? `<div class="stats"><div><b>${esc(d.rating.toFixed(1))}</b><span>Star rating</span></div><div><b>${d.count}</b><span>Google reviews</span></div></div>` : ""}</div></div></section>
<section id="services" style="padding-top:30px"><div class="w"><div class="sh rv0"><div><div class="eb">What we do</div><h2>${esc(t.label)} services</h2></div><p>${esc(t.pitch.replace("{town}", town))}</p></div><div class="sv">${svcCards("")}</div></div></section></div>` +
    steps + reviewsBlock(d) +
    `<section id="faq" class="lt"><div class="w fq"><div class="rv0"><div class="eb">Questions</div><h2 style="margin:16px 0 22px">Good to know</h2>${faq}</div>
<div class="rv0" id="area"><div class="eb">Service area</div><h2 style="margin:16px 0 22px">${esc(town)} and nearby</h2><div class="map"><iframe title="Map of ${esc(town)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${mapQ}&z=11&output=embed"></iframe>
<div class="mt"><span style="display:flex;gap:8px;align-items:center">${ICON.pin} ${esc(d.area || town)}</span>${okUrl(d.mapsUri) ? `<a class="btn" href="${esc(d.mapsUri)}" target="_blank" rel="noopener">Open in Google Maps</a>` : ""}</div></div></div></div></section>` +
    ctaFoot(d, t);
}
