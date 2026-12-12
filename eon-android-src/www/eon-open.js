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
