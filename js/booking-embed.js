// Keeps a HighLevel booking calendar (iframe) tall enough to show the times.
// Why: the calendar is taller once a day is picked (on a phone the times sit under the days) and HighLevel's own resizer
// (form_embed.js) does not attach to an iframe made after the page loaded or that sends its height late, so a fixed-height
// box with scrolling off cut the times off. This listens for the calendar's own height message, never lets the box be
// shorter than a safe minimum, and leaves scrolling on inside the box as a last resort.
(function () {
  window.ardeonBooking = function (f) {
    if (!f || f.__ardeonBooking) return;
    f.__ardeonBooking = 1;
    var min = function () { return window.innerWidth <= 620 ? 900 : 780; };
    var last = 0;
    var apply = function () { f.style.minHeight = min() + "px"; f.style.height = Math.max(last + 20, min()) + "px"; };
    f.setAttribute("scrolling", "auto");
    apply();
    window.addEventListener("resize", apply);
    window.addEventListener("message", function (e) {
      var d = e.data;
      if (!Array.isArray(d) || d[0] !== "highlevel.setHeight" || e.source !== f.contentWindow) return;
      var h = +(d[1] && d[1].height);
      if (h > 0 && h < 6000) { last = h; apply(); }
    });
  };
})();
