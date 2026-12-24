// Welcome forms: help the owner give us access to their web address, and find their Google listing.
// Used by welcome.html (setup call, data-mode="call") and website-welcome.html (no call, data-mode="phone").
// All form inputs are in the page's HTML (Netlify only saves fields it saw at deploy). This file only
// shows/hides them, runs the lookup (/api/domain-lookup) and draws the simple steps.
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var box = $("domain-box"); if (!box) return;
  var form = box.closest("form"), mode = box.getAttribute("data-mode") || "call";
  var esc = function(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); };

  // Dec 24 2026: GoDaddy owners get an access request from us (they tap Sign In to Give Access in GoDaddy's email). Everyone else adds
  // us as a helper on the setup call. We connect the address last, after they approve the new site.
  var TRUST = {
    godaddy: "GoDaddy doesn\'t let a helper change your payment methods or see your order history.",
    squarespace: "Squarespace doesn\'t let a domain manager see or change your payment information, or delete your web address."
  };
  var yesBox = $("domain-yes"), noNote = $("domain-no"), unsure = $("domain-unsure"), input = $("domain"),
      status = $("domain-status"), pickWrap = $("domain-pick-wrap"), pick = $("domain-where"),
      stepsBox = $("domain-steps"), whoWrap = $("domain-who-wrap"), hidden = $("domain-lookup"),
      accessFirst = form.querySelector('input[name="domain-access"]');

  function hasDomain(){ var r = form.querySelector('input[name="has-domain"]:checked'); return r ? r.value : ""; }
  function access(){ var r = form.querySelector('input[name="domain-access"]:checked'); return r ? r.value : ""; }

  // GoDaddy sign-in email: start from the email they gave above; stop following once they type their own.
  var gdIn = $("domain-godaddy-email"), mainEmail = form.querySelector('input[name="email"]'), gdTyped = false;
  function fillGdEmail(){ if (gdIn && mainEmail && !gdTyped) gdIn.value = mainEmail.value; }
  if (gdIn) gdIn.addEventListener("input", function(){ gdTyped = true; });
  if (mainEmail) mainEmail.addEventListener("input", fillGdEmail);

  function showSteps(key, label){
    var gw = $("gd-email-wrap"); if (gw) gw.classList.toggle("hidden", key !== "godaddy");
    if (key === "godaddy") fillGdEmail();
    if (!key || key === "unknown") { stepsBox.classList.add("hidden"); stepsBox.innerHTML = ""; return; }
    stepsBox.classList.remove("hidden");
    var nm = (label && key !== "other" && key !== "notsure" ? label : "");
    var how = 'On your ' + (mode === 'call' ? 'setup call' : 'phone call') + ' we\'ll ask you to add us as a helper' + (nm ? ' at ' + esc(nm) : '') + '. It takes about 1 minute.';
    if (key === 'godaddy') how = 'After you sign up, GoDaddy will email you a request from us. Its subject is "Ardeon Systems is requesting account access". Open it, tap <b>Sign In to Give Access</b>, sign in, and approve if it asks. If GoDaddy asks which web address, pick yours. About 1 minute.';
    stepsBox.innerHTML = '<p class="dt">' + (nm ? 'At ' + esc(nm) + ': nothing to do now.' : 'Nothing to do now.') + '</p><p>' + how +
      ' Then we connect it when your new site is ready. Your old site stays up until you\'ve seen it and said go.</p><p class="note">You stay the owner and can remove us any time.' + (TRUST[key] ? ' ' + TRUST[key] : '') + ' Please make sure you can sign in' + (nm ? ' to ' + esc(nm) : '') + '.</p>';
  }

  function sync(){
    var h = hasDomain(), yes = h === "Yes";
    yesBox.classList.toggle("hidden", !yes);
    if (noNote) noNote.classList.toggle("hidden", h !== "No");
    if (unsure) unsure.classList.toggle("hidden", h !== "Not sure");
    input.required = yes; accessFirst.required = yes;
    var a = access();
    whoWrap.classList.toggle("hidden", !/^Someone else/.test(a));
    $("domain-who").required = yes && /^Someone else/.test(a);
  }
  Array.prototype.forEach.call(form.querySelectorAll('input[name="has-domain"], input[name="domain-access"]'), function(r){ r.addEventListener("change", sync); });

  pick.addEventListener("change", function(){
    var o = pick.options[pick.selectedIndex];
    showSteps(pick.value, o ? o.text : "");
  });

  var last = "";
  function lookup(){
    var d = input.value.trim(); if (!d || d === last) return; last = d;
    status.textContent = "Looking it up..."; var btn = $("domain-find"); btn.disabled = true;
    fetch("/api/domain-lookup?d=" + encodeURIComponent(d)).then(function(r){ return r.json(); }).then(function(j){
      btn.disabled = false;
      if (!j.ok) { status.textContent = j.error || "That doesn't look like a web address."; last = ""; return; }
      if (!j.found) {
        hidden.value = "Lookup: not found (" + j.domain + ")";
        status.textContent = "We couldn't find " + j.domain + ". Check the spelling, or pick where you bought it below.";
        pickWrap.classList.remove("hidden"); showSteps(pick.value, ""); // keep a company they already picked (or a saved draft) return;
      }
      var w = j.where, parts = [];
      hidden.value = "Lookup: " + j.domain + " | bought at: " + (j.registrar || "?") + " | settings (DNS) at: " + (w ? w.name : "?") +
        " (" + (j.nameServers || []).join(", ") + ") | email on it: " + (j.email || "none found");
      if (w) {
        parts.push("Found it! " + j.domain + " is at " + w.name + ".");
        pick.value = w.key; if (pick.value !== w.key) pick.value = "other";
        pickWrap.classList.add("hidden");
        showSteps(w.key, w.name);
      } else {
        parts.push("Found " + j.domain + (j.registrar ? " (bought at " + j.registrar + ")" : "") + ", but we couldn't tell which company runs it. Pick it below, or pick Not sure.");
        pickWrap.classList.remove("hidden"); showSteps(pick.value, ""); // keep a company they already picked (or a saved draft)
      }
      if (j.email) parts.push("Your email on this address keeps working. We won't touch it.");
      status.textContent = parts.join(" ");
    }).catch(function(){
      btn.disabled = false; last = "";
      status.textContent = "We couldn't look it up right now. Pick where you bought it below.";
      pickWrap.classList.remove("hidden"); showSteps(pick.value, "");
    });
  }
  $("domain-find").addEventListener("click", function(){ last = ""; lookup(); });
  input.addEventListener("change", lookup);

  box.addEventListener("click", function(e){
    var b = e.target.closest(".copy"); if (!b) return;
    try { navigator.clipboard.writeText(b.getAttribute("data-copy")); } catch(x) {}
    var t = b.textContent; b.textContent = "Copied"; setTimeout(function(){ b.textContent = t; }, 1500);
  });
  sync();
})();

// "Find my business on Google" button: opens Google Maps searching their business name + town.
(function(){
  var b = document.getElementById("gfind"); if (!b) return;
  var f = b.closest("form");
  b.addEventListener("click", function(){
    var v = function(n){ var el = f.elements[n]; return el && el.value ? el.value.trim() : ""; };
    var q = [v("business-name"), v("towns") || v("address")].filter(Boolean).join(" ");
    window.open("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q || "my business"), "_blank", "noopener");
    var h = document.getElementById("gfind-help"); if (h) h.classList.remove("hidden");
  });
})();
