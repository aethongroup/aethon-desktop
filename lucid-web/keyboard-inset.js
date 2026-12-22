/* LUCID keyboard inset.
   The page keeps its own measurement of the keyboard, because two other sources were measured and
   both were wrong on a real device:
   - env(safe-area-inset-*) knows nothing about the keyboard at all.
   - the Android shell's --ime arrived as 299px while the keyboard on screen was about 860px of the
     phone's 1920, and then as 0 with the keyboard still up (run 51042568196, logcat "insets ...
     ime=299" then "ime=0"). A window inset is measured against a window that is itself being
     resized, so it cannot be trusted alone either.
   What a WebView does report honestly is the visual viewport: when the keyboard opens, the visual
   viewport shrinks and the layout viewport does not. innerHeight - visualViewport.height is the
   keyboard, measured in the same pixels the CSS uses.
   The page writes the answer as --kb and the CSS takes the largest of the three sources, so a source
   that lies low cannot shrink the lift and one that lies high cannot stretch it. Nothing here
   replaces --ime; it is kept as the shell's own claim, and max() decides.
   Loaded before app.js so the first focus already has a listener. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.__lucidKeyboardInset = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* A keyboard is at least this much of the window, and never this much: below the floor it is a few
     pixels of viewport jitter or an autocomplete strip, above the ceiling it is not a keyboard but a
     number that arrived from the wrong place. */
  var FLOOR_RATIO = 0.12;
  var CEIL_RATIO = 0.85;

  function num(v) {
    v = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(v) && v > 0 ? v : 0;
  }

  function compute(o) {
    o = o || {};
    var inner = num(o.innerHeight);
    if (!inner) return 0;
    var floor = inner * (o.minRatio == null ? FLOOR_RATIO : o.minRatio);
    var ceil = inner * (o.maxRatio == null ? CEIL_RATIO : o.maxRatio);

    /* The visual viewport is the source that cannot lie low: the layout viewport stays put while the
       keyboard opens, and the visual viewport is what is left above it. */
    var vvHeight = num(o.vvHeight);
    var vvTop = num(o.vvOffsetTop);
    var lift = vvHeight > 0 ? Math.max(0, inner - vvHeight - vvTop) : 0;

    /* The shell's claim is used when it is plausible and the viewport says nothing. A value above the
       ceiling is discarded rather than clamped: clamping 268079 to 680 would lift the composer by a
       number nobody measured. */
    var shell = num(o.shellIme);
    if (shell > 0 && shell <= ceil && shell > lift) lift = shell;

    if (lift < floor) return 0;
    if (lift > ceil) lift = ceil;
    return Math.round(lift);
  }

  function bind(win, doc) {
    if (!win || !doc || !doc.documentElement) return null;
    var root = doc.documentElement;
    var last = null;
    var timer = null;

    function shellIme() {
      try { return parseFloat(win.getComputedStyle(root).getPropertyValue('--ime')) || 0; }
      catch (e) { return 0; }
    }

    function apply() {
      var vv = win.visualViewport;
      var lift = compute({
        innerHeight: win.innerHeight,
        vvHeight: vv ? vv.height : 0,
        vvOffsetTop: vv ? vv.offsetTop : 0,
        shellIme: shellIme()
      });
      if (lift !== last) {
        last = lift;
        root.style.setProperty('--kb', lift + 'px');
      }
      return lift;
    }

    /* The shell pushes --ime from its own thread and can arrive after the visual viewport has already
       settled, so while a field is focused the answer is re-read a few times a second. It stops on
       blur, and it writes nothing when nothing changed. */
    function poll(on) {
      if (on) {
        if (timer) return;
        timer = win.setInterval(apply, 250);
      } else if (timer) {
        win.clearInterval(timer);
        timer = null;
      }
    }

    apply();
    if (win.visualViewport && win.visualViewport.addEventListener) {
      win.visualViewport.addEventListener('resize', apply);
      win.visualViewport.addEventListener('scroll', apply);
    }
    win.addEventListener('resize', apply);
    win.addEventListener('orientationchange', apply);
    doc.addEventListener('focusin', function () { apply(); poll(true); });
    doc.addEventListener('focusout', function () { poll(false); win.setTimeout(apply, 60); });

    return { apply: apply, compute: compute };
  }

  return { compute: compute, bind: bind };
});
