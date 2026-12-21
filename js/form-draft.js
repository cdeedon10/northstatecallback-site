/* Saves a half-done welcome form on this phone or computer (Chris, Dec 16), so an owner who
   closes the page can pick up where they left off. Text answers and ticks only: never the EIN,
   never files, never hidden fields. Kept 30 days, deleted the moment the form is sent
   (the page calls window.ardeonDraftClear()). A copy of the text answers is also kept on our server (see below). */
(function(){
  var form = document.querySelector('form[name="setup-info"], form[name="website-info"]');
  if (!form) return;
  // Chris filling it in with a client (Hub "Fill welcome form with them", ?with=1): never save or
  // restore anything on his device, so one client's answers can't show up in another's form.
  if (new URLSearchParams(location.search).get("with") === "1") {
    var s = document.createElement("p");
    s.className = "draft-note"; s.setAttribute("role", "status");
    s.textContent = "Filling this in for your client. Type THEIR name, email and cell, not yours. Nothing is saved on this device.";
    s.style.cssText = "background:rgba(250,204,21,.1);border:1px solid rgba(250,204,21,.45);border-radius:10px;padding:10px 12px;margin:0 0 16px;font-size:15px";
    form.insertBefore(s, form.firstChild);
    return;
  }
  var KEY = "ardeon-draft-" + form.getAttribute("name"), DAYS = 30, SKIP = { ein: 1, "bot-field": 1, "paid-ref": 1, "form-name": 1 };
  var store; try { store = window.localStorage; store.getItem("x"); } catch (e) { return; }
  var cleared = false, touched = false; // only save once the owner has typed something (not just the payment prefill)
  function fields(){ return Array.prototype.filter.call(form.elements, function(el){
    return el.name && !SKIP[el.name] && !/^(file|hidden|submit|button|password)$/.test(el.type) && el.tagName !== "BUTTON"; }); }
  function save(){
    if (cleared || !touched) return;
    var d = {}, any = false;
    fields().forEach(function(el){
      if (el.type === "checkbox" || el.type === "radio") { if (el.checked) { (d[el.name] = d[el.name] || []).push(el.value); any = true; } }
      else if (el.value) { d[el.name] = el.value; any = true; }
    });
    try { if (any) store.setItem(KEY, JSON.stringify({ at: Date.now(), d: d })); else store.removeItem(KEY); } catch (e) {}
  }
  // Dec 21: a copy of the text answers also goes to our server (never the EIN, never files), so Chris can open
  // a half-done form and finish it with the owner. Only for a real paid checkout (paid-ref). Deleted when sent.
  function ref(){ var r = form.elements["paid-ref"]; return r && /^cs_(live|test)_[A-Za-z0-9]+$/.test(r.value) ? r.value : ""; }
  function body(){
    var u = new URLSearchParams(); u.append("form-name", form.getAttribute("name")); u.append("paid-ref", ref());
    fields().forEach(function(el){
      if (el.type === "checkbox" || el.type === "radio") { if (el.checked) u.append(el.name, el.value); }
      else if (el.value) u.append(el.name, el.value);
    });
    return u.toString();
  }
  var lastSent = "";
  function sendUp(){
    if (cleared || !touched || !ref()) return;
    var b = body(); if (b === lastSent) return; lastSent = b;
    try { fetch("/api/form-draft", { method: "POST", body: b, keepalive: true }).catch(function(){}); } catch (e) {}
  }
  var t = null, tu = null;
  function later(){ clearTimeout(tu); tu = setTimeout(sendUp, 4000); clearTimeout(t); t = setTimeout(save, 400); }
  // A deliberate tap that fills a box (Google pick, ready answer) counts like typing.
  window.ardeonDraftTouch = function(){ touched = true; later(); };
  window.ardeonDraftClear = function(){ var had = !!lastSent; cleared = true; clearTimeout(t); clearTimeout(tu);
    if (ref() && (had || touched)) { try { fetch("/api/form-draft?clear=1", { method: "POST", body: "form-name=" + encodeURIComponent(form.getAttribute("name")) + "&paid-ref=" + encodeURIComponent(ref()), keepalive: true }).catch(function(){}); } catch (e) {} } try { store.removeItem(KEY); } catch (e) {} };
  // Restore (only when the form is still showing, i.e. not already sent).
  var raw = null; try { raw = JSON.parse(store.getItem(KEY) || "null"); } catch (e) {}
  if (raw && raw.d && Date.now() - raw.at > DAYS * 864e5) { store.removeItem(KEY); raw = null; }
  if (raw && raw.d && !form.classList.contains("hidden")) {
    var n = 0;
    fields().forEach(function(el){
      var v = raw.d[el.name]; if (v == null) return;
      if (el.type === "checkbox" || el.type === "radio") {
        var on = [].concat(v).indexOf(el.value) >= 0;
        if (on && !el.checked) { el.checked = true; el.dispatchEvent(new Event("change", { bubbles: true })); n++; }
      } else if (!el.value) {
        el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); n++;
      }
    });
    if (n) {
      touched = true; window.ardeonDraftRestored = n;
      var p = document.createElement("p");
      p.className = "draft-note";
      p.setAttribute("role", "status");
      p.textContent = "Welcome back! We saved your answers from last time. " + (form.elements.ein ? "Your logo, photos and EIN aren't saved, so add those again." : "Your logo and photos aren't saved, so add those again.");
      p.style.cssText = "background:rgba(13,138,125,.12);border:1px solid rgba(13,138,125,.5);border-radius:10px;padding:10px 12px;margin:0 0 16px;font-size:15px";
      form.insertBefore(p, form.firstChild);
    }
  }
  function typed(ev){ if (ev.isTrusted) { touched = true; later(); } else if (touched) later(); }
  form.addEventListener("input", typed);
  form.addEventListener("change", typed);
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", function(){ if (document.hidden) { save(); sendUp(); } });
})();
