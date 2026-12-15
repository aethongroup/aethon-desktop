/* EON opening screen - the one screen before the app.
 *
 * EON's own mark on EON's own night (#030c1b) with EON's cyan (#70e0f0 / #22d3ee).
 * Nothing borrowed: no shared overlay, no film, no first-run dialog.
 *
 * First painted frame = the Android launch drawable: background #030c1b, the same mark at the same size in
 * dp, centred, every ring and beam still invisible. On Android the size is fixed to the platform splash; on a
 * desktop window, which has no platform splash to agree with, it scales with the window inside a clamp.
 *
 * Three styles, a different one on every open (the user's rule, 2026-11-30):
 *   0 orbit - two thin rings turn around the mark in opposite directions
 *   1 pulse - rings leave the mark outward and fade, like a heartbeat
 *   2 beam  - a light beam opens behind the mark and the mark lifts into it
 *
 * Self-starting from its own script tag (data-bg only: the mark is embedded, never fetched), so no
 * inline call is needed.
 */
(function () {
  var STYLE_KEY = 'eon.open.style';
  var COUNT = 3;

  var THUMB = 'data:image/webp;base64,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';

  function nextStyle() {
    var last = -1;
    try {
      var v = parseInt(localStorage.getItem(STYLE_KEY), 10);
      if (v >= 0 && v < COUNT) last = v;
    } catch (e) {}
    var i = last < 0 ? Math.floor(Math.random() * COUNT) : (last + 1) % COUNT;
    try { localStorage.setItem(STYLE_KEY, String(i)); } catch (e) {}
    return i;
  }

  var cl = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var sg = function (t, a, b) { return cl((t - a) / (b - a), 0, 1); };
  var eo = function (x) { return 1 - Math.pow(1 - x, 3); };
  var eio = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

  var started = false;
  function play(o) {
    if (started) return;
    started = true;
    o = o || {};
    var done = false, root = null, raf = 0, t0 = 0, hard = 0, poll = 0, prevOverflow = '';

    try {
      var calm = false;
      try { calm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

      var idx = (typeof o.style === 'number') ? o.style : nextStyle();
      var BG = o.bg || '#030c1b';

      /* Two numbers for two different constraints. Neither is a copy of the other.
         MARK_H_ANDROID_DP: on Android the platform splash is drawn on a fixed 288 dp canvas, so the app has to
           draw the mark at exactly this many dp for the hand-over to be invisible on any screen. The splash
           bitmaps are generated from this line (tools/make-splash-marks.py), so this is the only place it is
           written.
         DESKTOP_MARK_*: on a desktop window nothing has to agree with the mark, so it scales with the window -
           a share of the short side, clamped so it is never a speck on a small window or a billboard on a
           large one. This is the only surface that scales, and it is deliberately independent of the Android
           number above. */
      var MARK_H_ANDROID_DP = 106.56;
      var DESKTOP_MARK_FRACTION = 0.15, DESKTOP_MARK_MIN_PX = 140, DESKTOP_MARK_MAX_PX = 260;
      var ON_ANDROID = /Android/i.test(navigator.userAgent || '') || !!window.eonAndroid;
      var H0 = ON_ANDROID ? MARK_H_ANDROID_DP : Math.round(Math.min(DESKTOP_MARK_MAX_PX,
        Math.max(DESKTOP_MARK_MIN_PX, Math.min(innerWidth, innerHeight) * DESKTOP_MARK_FRACTION)));
      var W0 = H0 * 303 / 337;
      var DUR = calm ? 0.60 : 0.90;   /* fade completes here */
      var GONE = calm ? 0.80 : 1.15;  /* the overlay is removed here, so the app is up by 1.15s */
      var SPEED = 1.95 / 1.15;        /* the motion windows were authored for a 1.95s screen */

      /* the overlay is fixed to the window: suppress the document scrollbar while it is up so a
         desktop window does not shift the mark 7px left, then release it in finish() */
      try {
        prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
      } catch (e) {}
      try {
        if (!document.getElementById('eonopenCSS')) {
          var st = document.createElement('style'); st.id = 'eonopenCSS';
          st.textContent = '@keyframes eonopen-out{0%,97%{opacity:1;visibility:visible}100%{opacity:0;visibility:hidden;pointer-events:none}';
          (document.head || document.documentElement).appendChild(st);
        }
      } catch (e) {}
      /* The opening screen already exists in index.html, painted by splash.css before the app mounts.
         Adopt that node: creating a second one would paint a fresh overlay over the first and the
         hand-over would be visible as a flash. */
      root = document.getElementById('eonopen');
      if (!root) {
        root = document.createElement('div');
        root.id = 'eonopen';
        root.setAttribute('aria-hidden', 'true');
      }
      root.style.cssText =
        /* the mark stays in the cover's own background after the script adopts the node: the film's
           mark is motion on top of it, never the only place the mark exists, so a stall can never show
           a fill with nothing in it */
        'position:fixed;inset:0;z-index:2147483000;background:' + BG + ' url(' + THUMB + ') center/126px 140px no-repeat' +
        ';overflow:hidden;touch-action:manipulation;opacity:1;will-change:opacity;pointer-events:none;' +
        'animation:eonopen-out 8s linear forwards';

      var NS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + innerWidth + ' ' + innerHeight);
      svg.setAttribute('width', innerWidth);
      svg.setAttribute('height', innerHeight);
      svg.style.cssText = 'position:absolute;inset:0;overflow:visible;pointer-events:none';
      var cx = innerWidth / 2, cy = innerHeight / 2;

      /* the beam (style 2) sits behind the mark */
      var beam = document.createElement('div');
      beam.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + Math.round(W0 * 0.5) + 'px;height:' +
        Math.round(innerHeight * 1.2) + 'px;margin:' + Math.round(-innerHeight * 0.6) + 'px 0 0 ' +
        Math.round(-W0 * 0.25) + 'px;background:linear-gradient(to bottom,transparent,rgba(112,224,240,.30) 35%,rgba(112,224,240,.55) 50%,rgba(112,224,240,.30) 65%,transparent);filter:blur(14px);opacity:0;transform:scaleX(.2)';

      var glow = document.createElement('div');
      glow.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + Math.round(W0 * 3) + 'px;height:' +
        Math.round(W0 * 3) + 'px;margin:' + Math.round(-W0 * 1.5) + 'px 0 0 ' + Math.round(-W0 * 1.5) +
        'px;border-radius:50%;background:radial-gradient(circle,rgba(112,224,240,.20),rgba(34,211,238,.05) 45%,transparent 70%);opacity:0';

      var box = document.createElement('div');
      box.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + W0 + 'px;height:' + H0 + 'px;margin:' +
        (-H0 / 2) + 'px 0 0 ' + (-W0 / 2) + 'px';

      /* The mark here is motion, not the guarantee. Promoting it (will-change:transform) let the
         compositor paint the cover's fill without it while the main thread was busy - a blank dark
         screen for seconds over an app that had already painted. The cover's own background carries
         the static mark (#eonopen in index.html), so the frame a person sees first never depends on
         this element existing or on any compositor decision about it. */
      var mk = document.createElement('div');
      mk.style.cssText =
        'position:absolute;inset:0;background:url(' + THUMB + ') center/contain no-repeat;opacity:1;' +
        'transform-origin:50% 50%';
      box.appendChild(mk);

      /* rings: two for orbit (style 0), three for pulse (style 1) */
      var rings = [];
      function ring(rx, ry, col, w) {
        var e = document.createElementNS(NS, 'ellipse');
        e.setAttribute('cx', cx); e.setAttribute('cy', cy);
        e.setAttribute('rx', rx); e.setAttribute('ry', ry);
        e.setAttribute('fill', 'none');
        e.setAttribute('stroke', col);
        e.setAttribute('stroke-width', w);
        e.setAttribute('opacity', '0');
        svg.appendChild(e);
        return e;
      }
      if (idx === 0) {
        rings.push(ring(W0 * 1.35, W0 * 0.62, '#70e0f0', 1.6));
        rings.push(ring(W0 * 0.78, W0 * 1.5, 'rgba(34,211,238,.55)', 1.2));
      } else if (idx === 1) {
        rings.push(ring(W0 * 0.62, W0 * 0.62, '#70e0f0', 1.6));
        rings.push(ring(W0 * 0.62, W0 * 0.62, '#70e0f0', 1.4));
        rings.push(ring(W0 * 0.62, W0 * 0.62, '#70e0f0', 1.2));
      }

      root.appendChild(beam);
      root.appendChild(glow);
      root.appendChild(svg);
      root.appendChild(box);
      (document.body || document.documentElement).appendChild(root);
      /* kept after it leaves: a resume raises this same node rather than building a second cover */
      EONApi.root = root;
      /* Nothing inside the cover may sit on its own compositor layer. A promoted descendant lets the
         compositor paint the cover's fill without it while the main thread is busy, which reads as a
         blank dark screen over an app that had already painted - the fault nine products shipped.
         The cover root keeps its own promotion: that is what lets its fade and hide run on the
         compositor during a stall. The mark is in the cover's own background, so the first frame does
         not depend on anything inside it. */
      (function stripPromotion(){
        var all = root.querySelectorAll('*');
        for (var i = 0; i < all.length; i++) {
          var st = all[i].style;
          if (!st) continue;
          st.willChange = 'auto';
          st.perspective = 'none';
          st.transformStyle = 'flat';
        }
      })();

      function finish(reason) {
        if (done) return;
        /* the up-marker survives the cover hiding: once the app has reported paint, a resume must say so */
        try { if (window.__eonAppUpAt) EONApi.painted = true; } catch (e) {}
        try {
          window.__eonOpenState = {
            startedAt: Math.round(EONApi.startedAt || 0),
            endedAt: Math.round(performance.now()),
            endedBy: reason || 'unknown',
            markFrozen: !!EONApi.frozen,
            frames: frames
          };
        } catch (e) {}
        done = true;
        cancelAnimationFrame(raf);
        clearTimeout(hard);
        if (poll) { clearInterval(poll); poll = 0; }
        try {
          /* the exit: the frame loop has eased the opacity, and this short fade finishes it the moment the
             app reports it has painted, so the opening never lingers as a second screen. No tap path exists:
             the layer is pointer-events:none for its whole life and can never take the first click. */
          root.style.transition = 'opacity .25s ease';
          root.style.opacity = '0';
          root.style.visibility = 'hidden';
          setTimeout(function () {
            try { root.remove(); } catch (e) {}
            try { document.documentElement.style.overflow = prevOverflow || ''; } catch (e) {}
            if (o.onDone) o.onDone();
          }, 270);
        } catch (e) { if (o.onDone) o.onDone(); }
      }

      /* Resume. The Android wrapper calls this when the app returns to the foreground and the page has
         not reported its first paint. It raises the SAME cover node - the one already built, with the
         cover's own fill and the mark static in its background - and the normal ready path takes it down
         when the app reports painted. Nothing here waits on a frame: the paint watch is a timer, the
         same one that owns the leave. */
      function recover() {
        if (!root) return 'gone';
        if (EONApi.painted) return 'gone';
        /* the cover can be in two states when a resume arrives: still in the document but hidden by the
           8 s inline animation, or already taken out. Both end the same way - the same node, made visible
           again - because a second cover built here would be a second look. */
        done = false;
        EONApi.frozen = false;
        try {
          root.style.transition = 'none';
          root.style.animation = 'none';
          root.style.opacity = '1';
          root.style.visibility = 'visible';
          document.documentElement.style.overflow = 'hidden';
          if (!root.isConnected) (document.body || document.documentElement).appendChild(root);
        } catch (e) { return 'gone'; }
        clearTimeout(hard);
        hard = setTimeout(function () { finish('backstop'); }, 8000);
        if (poll) { clearInterval(poll); poll = 0; }
        poll = setInterval(function () {
          if (done) return;
          try { if (window.__eonAppUpAt) { clearInterval(poll); poll = 0; ready(); } } catch (e) {}
        }, 120);
        return 'up';
      }
      recoverFn = recover;

      /* no tap-to-dismiss: an opening layer that takes the first click makes a working app look broken,
         and the layer is decoration over a live app, not a gate. Touches pass through it. */

      var frames = 0;
      var frame = function (now) {
        if (done) return;
        frames++;
        /* the clock starts when the surface is actually visible, never at construction: a packaged
           window can be painted while still hidden, and a ceiling armed then could fire before the
           window is ever shown */
        if (!t0) {
          try { if (document.visibilityState === 'hidden') { raf = requestAnimationFrame(frame); return; } } catch (e) {}
          t0 = now;
          clearTimeout(hard);
            }
        var t = (now - t0) / 1000;
        var fade = 1 - sg(t, calm ? 0.40 : 0.70, DUR);
        var ta = t * SPEED;
        var grow = eio(sg(ta, 0.30, 1.15));
        var S = 1 + 0.34 * grow;

        /* the box carries the mark, so it stays static: scaling it moves the mark through a promoted
           ancestor, and no amount of clearing will-change fixes that. The glow and the beam below are
           decorations and may move freely. */
        glow.style.opacity = 0.95 * eo(sg(ta, 0.34, 1.15));

        if (idx === 0) {
          /* orbit: the rings turn, one clockwise, one against it */
          var a = eo(sg(ta, 0.32, 1.10));
          rings[0].setAttribute('opacity', a > 0 ? String(0.85 * (1 - sg(ta, 1.30, 1.80))) : '0');
          rings[0].setAttribute('transform', 'rotate(' + (a * 46) + ' ' + cx + ' ' + cy + ')');
          rings[1].setAttribute('opacity', a > 0 ? String(0.55 * (1 - sg(ta, 1.30, 1.80))) : '0');
          rings[1].setAttribute('transform', 'rotate(' + (-a * 34) + ' ' + cx + ' ' + cy + ')');
          mk.style.transform = 'none';
          beam.style.opacity = 0;
        } else if (idx === 1) {
          /* pulse: three rings leave the mark, staggered */
          for (var k = 0; k < 3; k++) {
            var q = sg(ta, 0.34 + k * 0.22, 1.05 + k * 0.22);
            var sc = 0.75 + q * 1.35;
            rings[k].setAttribute('opacity', (q > 0 && q < 1) ? String(0.8 * (1 - q)) : '0');
            rings[k].setAttribute('transform', 'translate(' + cx + ' ' + cy + ') scale(' + sc + ') translate(' + (-cx) + ' ' + (-cy) + ')');
          }
          mk.style.transform = 'none';
          beam.style.opacity = 0;
        } else {
          /* beam: a light column opens behind the mark and the mark rises into it */
          var b = eio(sg(ta, 0.38, 1.15));
          beam.style.opacity = String(0.9 * eo(sg(ta, 0.38, 1.15)) * (1 - sg(ta, 1.25, 1.80)));
          beam.style.transform = 'scaleX(' + (0.2 + 0.9 * b) + ')';
          mk.style.transform = 'none';
        }

        /* the screen ends when the app reports its first paint (EONOpen.ready) or on a tap. If the app
           has not painted by 2.5 s the motion freezes and the settled mark stays: a mark still moving at
           four seconds reads as stuck. The 8 s CSS animation is the only thing that ends it after that,
           and it is a last resort for a page that never paints at all. */
        if (t >= 2.5) { EONApi.frozen = true; return; }
        raf = requestAnimationFrame(frame);
      };

      raf = requestAnimationFrame(frame);
      hard = setTimeout(function () { finish('backstop'); }, 8000);
      /* second path, and it is a timer on purpose: a missed report must still hide the screen. During the
         Android hand-off the WebView can stop producing frames, so nothing about hiding may wait on one.
         The poll asks for the app's own report and goes through ready(), so the floor still applies. */
      poll = setInterval(function () {
        if (done) return;
        try { if (window.__eonAppUpAt) { clearInterval(poll); poll = 0; ready(); } } catch (e) {}
      }, 120);
      EONApi.finish = finish;
      try { EONApi.startedAt = performance.now(); } catch (e) {}
    } catch (err) {
      try { if (root && root.parentNode) root.parentNode.removeChild(root); } catch (e) {}
      if (o.onDone) { try { o.onDone(); } catch (e) {} }
    }
  }

  var EONApi = {};
  var recoverFn = null;
  /* The page's own answer on resume, in the one shape the wrapper's gate reads. It asks the cover what it
     did rather than asserting, so a line that says cover=up means a cover is actually up. */
  function reportResume() {
    var cover = 'gone';
    try { cover = recoverFn ? recoverFn() : 'gone'; } catch (e) { cover = 'gone'; }
    /* current state, not a cleared marker: the app's own report is the authority on painted, and hidden is
       derived from the same reading as vis so the two can never contradict each other */
    var vis = document.visibilityState || 'unknown';
    var painted = (EONApi.painted || window.__eonAppUpAt) ? '1' : '0';
    var line = 'after resume vis=' + vis +
      ' hidden=' + (vis === 'hidden' ? 'true' : 'false') +
      ' cover=' + cover + ' painted=' + painted;
    try {
      if (window.eonAndroid && window.eonAndroid.mark) {
        window.eonAndroid.mark(line);
        /* what is in front, straight from the wrapper, in the same key=value shape: a gate parses this and
           fails when cur=unknown, instead of measuring whatever happens to be on screen */
        if (window.eonAndroid.focus) {
          var f = window.eonAndroid.focus();
          if (f) window.eonAndroid.mark(f);
        }
      }
    } catch (e) {}
    return line;
  }
  try {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { try { reportResume(); } catch (e) {} }
    });
  } catch (e) {}
  /* the app calls this from its first painted frame. The screen leaves then, except that it never
     leaves before MIN_MS of mark: a fast device would otherwise flash the mark for a quarter second,
     which reads as a glitch rather than an opening. A slow device hides it immediately. */
  function ready() {
    try {
      EONApi.painted = true;
      var MIN_MS = 700;
      var left = EONApi.startedAt ? (MIN_MS - (performance.now() - EONApi.startedAt)) : 0;
      if (left > 0) setTimeout(function () { try { if (EONApi.finish) EONApi.finish('app-ready'); } catch (e) {} }, left);
      else if (EONApi.finish) EONApi.finish('app-ready');
    } catch (e) {}
  }
  window.EONOpen = {
    play: play, nextStyle: nextStyle, ready: ready,
    recover: function () { try { return recoverFn ? recoverFn() : 'gone'; } catch (e) { return 'gone'; } },
    reportResume: reportResume
  };

  try {
    var cs = document.currentScript;
    /* the mark is embedded in this file and is the only thing the first frame can draw; a mark path
       here would reintroduce a fetch and a decode race, so the tag cannot pass one */
    if (cs) play({ bg: cs.getAttribute('data-bg') || undefined });  } catch (e) {}
})();
