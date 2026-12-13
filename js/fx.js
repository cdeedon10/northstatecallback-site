/* Ardeon Systems: motion for the site.
   Smooth scrolling (mouse/trackpad only), scroll progress line, hero fade as you scroll,
   mission words that light up, click ripple + tap burst, pointer glow, magnetic buttons,
   card spotlight. Nothing moves when the visitor asks for reduced motion. */
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  /* smooth, weighted scrolling (desktop only; phones keep their own scrolling) */
  var lenis = null;
  if (fine && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.1, anchors: { offset: -84 } });
    (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(performance.now());
    window.ardLenis = lenis;
  }

  /* scroll-driven bits: hero fades and lifts, mission words light up */
  var hero = document.querySelector('[data-hero]');
  var heroCopy = hero && hero.querySelector('.wrap');
  var heroArt = hero && hero.querySelector('.hvi');
  var words = $$('[data-words]').map(function (el) { return { el: el, w: $$('.w', el) }; });
  var ticking = false;
  function onScroll() {
    ticking = false;
    var vh = innerHeight;
    if (hero) {
      var h = hero.offsetHeight, p = Math.min(1, Math.max(0, scrollY / h));
      heroCopy.style.transform = 'translate3d(0,' + (-p * 10) + '%,0)';
      heroCopy.style.opacity = String(1 - p * 0.75);
      if (heroArt) heroArt.style.transform = 'translate3d(0,' + (p * 8) + '%,0)';
    }
    words.forEach(function (o) {
      var r = o.el.getBoundingClientRect();
      var start = vh * 0.85, end = vh * 0.45;
      var p = Math.min(1, Math.max(0, (start - r.top) / (start - end + r.height * 0.5)));
      var n = Math.round(p * o.w.length);
      for (var i = 0; i < o.w.length; i++) o.w[i].classList.toggle('on', i < n);
    });
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* click ripple inside buttons */
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.btn, .ask, .menu-btn');
    if (b) {
      var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, s = document.createElement('span');
      s.className = 'fx-ripple';
      s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
      b.appendChild(s); setTimeout(function () { s.remove(); }, 750);
    }
  });
  /* tap burst: a small ring and sparks where you click or tap */
  document.addEventListener('click', function (e) {
    if (!e.clientX && !e.clientY) return;
    var g = document.createElement('div'); g.className = 'fx-burst';
    g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px';
    var html = '<i class="fx-ring"></i>';
    for (var i = 0; i < 6; i++) html += '<i class="fx-dot" style="--a:' + (i * 60 + 15) + 'deg"></i>';
    g.innerHTML = html; document.body.appendChild(g); setTimeout(function () { g.remove(); }, 650);
  });

  if (!fine) return;

  /* soft teal glow that trails the pointer in the hero and the bottom "free mockup" band */
  $$('[data-hero], [data-glow], #contact').forEach(function (host) {
    host.classList.add('fx-host');
    var glow = document.createElement('div'); glow.className = 'fx-glow'; host.insertBefore(glow, host.firstChild);
    var tx = 0, ty = 0, x = 0, y = 0, on = false, run = false;
    function step() {
      x = lerp(x, tx, 0.12); y = lerp(y, ty, 0.12);
      glow.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      if (Math.abs(x - tx) + Math.abs(y - ty) > 0.5 || on) requestAnimationFrame(step); else run = false;
    }
    host.addEventListener('pointermove', function (e) {
      var r = host.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top;
      if (!on) { on = true; host.classList.add('fx-in'); if (!x && !y) { x = tx; y = ty; } }
      if (!run) { run = true; requestAnimationFrame(step); }
    });
    host.addEventListener('pointerleave', function () { on = false; host.classList.remove('fx-in'); });
  });

  /* buttons lean toward the pointer */
  $$('.btn').forEach(function (b) {
    b.classList.add('fx-mag');
    b.addEventListener('pointermove', function (e) {
      var r = b.getBoundingClientRect();
      b.style.translate = ((e.clientX - r.left - r.width / 2) * 0.18) + 'px ' + ((e.clientY - r.top - r.height / 2) * 0.28) + 'px';
    });
    b.addEventListener('pointerleave', function () { b.style.translate = '0 0'; });
  });

  /* cards: a soft light follows the pointer */
  $$('.cell, .plan, .res > div, .step, .values > div, .pcards article, .chat').forEach(function (c) {
    c.classList.add('fx-card');
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
})();
