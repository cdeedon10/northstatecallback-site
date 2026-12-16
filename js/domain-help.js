// Welcome forms: help the owner give us access to their web address, and find their Google listing.
// Used by welcome.html (setup call, data-mode="call") and website-welcome.html (no call, data-mode="phone").
// All form inputs are in the page's HTML (Netlify only saves fields it saw at deploy). This file only
// shows/hides them, runs the lookup (/api/domain-lookup) and draws the simple steps.
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var box = $("domain-box"); if (!box) return;
  var form = box.closest("form"), mode = box.getAttribute("data-mode") || "call";
  var EMAIL = "ardeonsystems@gmail.com", NAME = "Ardeon Systems";
  var esc = function(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); };

  // Steps per company. Checked against each company's own help pages (Dec 14 2026).
  var who = 'Name: <b>' + NAME + '</b>. Email: <b>' + EMAIL + '</b> <button type="button" class="copy" data-copy="' + EMAIL + '">Copy email</button>';
  var STEPS = {
    godaddy: { name: "GoDaddy", url: "https://account.godaddy.com/access", steps: [
      'Tap the button below and sign in to GoDaddy.', 'Tap <b>Invite to Access</b>.', who,
      'Pick <b>Domains Only</b>. If it asks, pick <b>Management</b> (not Transfer).', 'Tap <b>Invite</b>. Done!'],
      safe: "You stay the owner. We can't buy anything, see your card, or move your web address." },
    squarespace: { name: "Squarespace", url: "https://domains.squarespace.com", steps: [
      'Tap the button below and sign in to Squarespace.', 'Tap your web address.', 'Tap <b>Permissions</b>.',
      'Tap <b>Invite domain manager</b>.', who, 'Tap <b>Submit</b>. Done!'],
      safe: "You stay the owner. We can't see your billing or delete your web address." },
    wix: { name: "Wix", url: "https://manage.wix.com", steps: [
      'Tap the button below and sign in to Wix.', 'Open your site. Tap <b>Settings</b>, then <b>Roles &amp; permissions</b>.',
      'Tap <b>Invite people</b>.', who, 'Pick the role <b>Domain Manager</b>, then send the invite. Done!'],
      safe: "You stay the owner. A Domain Manager can't buy anything." },
    namecheap: { name: "Namecheap", url: "https://ap.www.namecheap.com/domains/list/", steps: [
      'Tap the button below and sign in to Namecheap.', 'Tap <b>Manage</b> next to your web address.',
      'Tap <b>Sharing &amp; Transfer</b>. Under <b>Share Access</b>, type <b>' + EMAIL + '</b> <button type="button" class="copy" data-copy="' + EMAIL + '">Copy email</button> and tap <b>Add</b>.',
      'Tick only the DNS settings, then confirm. Done!'],
      safe: "You stay the owner and pick what we can change." }
  };
  var LATER = mode === "call"
    ? "No steps needed now. We'll do it together on your setup call. It takes about 2 minutes. Just have your login for it handy."
    : "No steps needed now. We'll text you when your site is ready and do it with you on a short call. It takes about 2 minutes. Just have your login for it handy.";

  var yesBox = $("domain-yes"), noNote = $("domain-no"), unsure = $("domain-unsure"), input = $("domain"),
      status = $("domain-status"), pickWrap = $("domain-pick-wrap"), pick = $("domain-where"),
      stepsBox = $("domain-steps"), whoWrap = $("domain-who-wrap"), hidden = $("domain-lookup"),
      accessFirst = form.querySelector('input[name="domain-access"]');

  function hasDomain(){ var r = form.querySelector('input[name="has-domain"]:checked'); return r ? r.value : ""; }
  function access(){ var r = form.querySelector('input[name="domain-access"]:checked'); return r ? r.value : ""; }

  function showSteps(key, label){
    var s = STEPS[key];
    if (!key || key === "unknown") { stepsBox.classList.add("hidden"); stepsBox.innerHTML = ""; return; }
    stepsBox.classList.remove("hidden");
    if (!s) { stepsBox.innerHTML = '<p>' + esc(label && key !== "other" && key !== "notsure" ? LATER.replace("login for it", label + " login") : LATER) + '</p>'; return; }
    stepsBox.innerHTML = '<p class="dt">Give us access at ' + s.name + ' (about 1 minute, no password needed):</p><ol>' +
      s.steps.map(function(x){ return '<li>' + x + '</li>'; }).join("") +
      '</ol><a class="btn" href="' + s.url + '" target="_blank" rel="noopener">Open ' + s.name + '</a><p class="note">' + s.safe +
      ' Stuck? Pick "Do it with me" below and we\'ll help.</p>';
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
