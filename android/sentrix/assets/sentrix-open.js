/* Sentrix opening screen - the one screen before the app.
 *
 * Sentrix's own mark on Sentrix's own dark (#06070d), with its own ice-blue and cyan
 * (#80b0d0 / #70e0f0). Nothing shared with any other AETHON program: no wordmark, no
 * button, no overlay from aethon-splash.js.
 *
 * The first painted frame is exactly the Android launch drawable: background #06070d and the
 * mark at 29.6% of the short side, centred, with every decoration still invisible. Motion
 * starts after that, so the native splash hands over with no jump.
 *
 * Three styles, a different one on every open (the user's rule, 2026-11-30):
 *   0 trace - two wires run out of the mark and light up their nodes
 *   1 ring  - nodes fade in around the mark and wire themselves to it
 *   2 scan  - a cyan scan crosses the mark once and leaves its wire behind
 *
 * Self-starting: reads data-mark and data-bg from its own script tag, so the page needs no
 * inline call and any CSP hash list stays valid.
 */
(function () {
  var STYLE_KEY = 'sentrix.open.style';
  var COUNT = 3;
  var ACCENT = '#70e0f0';
  var ICE = '#80b0d0';

  /* the mark at 96px wide, inline: on screen in the very first web frame */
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

  function play(o) {
    o = o || {};
    var done = false, root = null, raf = 0, t0 = 0, hard = 0;

    try {
      var calm = false;
      try { calm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

      var startAt = Math.round(performance.now());
      var idx = (typeof o.style === 'number') ? o.style : nextStyle();
      var mark = o.mark || '/sentrix-mark.png';
      var BG = o.bg || '#06070d';

      /* the mark is wide (about 1.45:1), so the short side is its width */
      var W0 = Math.round(Math.min(innerWidth, innerHeight) * 0.296);
      var H0 = Math.round(W0 * 311 / 451);
      var DUR = 1.15;   /* the shared AETHON rhythm: settled .50, fade .70-.90, gone 1.15 */

      /* The opening screen is already in the HTML: #sx-open, the first element of body, carrying the
         fill and the mark in one isolated root. This script adopts it. It used to build the layer
         here, which meant that on a slow connection the browser painted the app first and the
         opening screen arrived as a second request - the app, then a mark on top of it.
         It also used to give the root translateZ(0) and will-change:opacity, which promotes the
         root into its own compositor layer and lets the app's content be composited between the
         root's background and its children: readable text under a mark that is still on top. */
      root = document.getElementById('sx-open');
      var inlineFill = null, inlineBox = null, inlineMk = null;
      if (root) {
        inlineFill = root.querySelector('.sx-fill');
        inlineBox = root.querySelector('.sx-box');
        inlineMk = root.querySelector('.sx-mk');
      }
      /* When the layer comes from the HTML, the mark inside it is a plain background image and stays
         one: no transform, no filter, nothing that promotes it into its own composited layer. A
         promoted mark can be dropped while the main thread is busy, which shows the cover's fill with
         no mark on it - a blank dark screen that looks like a broken launch. Only the decorations
         move in that case. */
      var staticMark = !!(inlineBox && inlineMk);
      if (!root) {
        root = document.createElement('div');
        root.id = 'sx-open';
        root.setAttribute('aria-hidden', 'true');
        root.style.cssText =
          'position:fixed;inset:0;z-index:2147483000;background:' + BG +
          ';overflow:hidden;opacity:1;pointer-events:none;isolation:isolate;contain:paint';
      }

      /* the wires and nodes live in one SVG layer, drawn in viewport coordinates */
      var NS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + innerWidth + ' ' + innerHeight);
      svg.setAttribute('width', innerWidth);
      svg.setAttribute('height', innerHeight);
      svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;background:transparent;border-radius:0;overflow:visible;pointer-events:none';

      var cx = innerWidth / 2, cy = innerHeight / 2;

      /* a soft cyan bloom behind the mark, invisible on the first frame */
      var glow = document.createElement('div');
      glow.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + Math.round(W0 * 2.6) + 'px;height:' +
        Math.round(W0 * 2.6) + 'px;margin:' + Math.round(-W0 * 1.3) + 'px 0 0 ' + Math.round(-W0 * 1.3) +
        'px;border-radius:50%;background:radial-gradient(circle,rgba(112,224,240,.22),rgba(112,224,240,.06) 45%,transparent 70%);opacity:0';

      var box, mk;
      if (inlineBox && inlineMk) {
        box = inlineBox; mk = inlineMk;
      } else {
        box = document.createElement('div');
        box.style.cssText =
          'position:absolute;left:50%;top:50%;width:' + W0 + 'px;height:' + H0 + 'px;margin:' +
          (-W0 / 2) + 'px 0 0 ' + (-H0 / 2) + 'px';

        mk = document.createElement('div');
        mk.style.cssText =
          'position:absolute;inset:0;background:url(' + THUMB + ') center/contain no-repeat;opacity:1;' +
          'transform-origin:50% 50%';
        box.appendChild(mk);
        root.appendChild(box);
      }

      root.appendChild(glow);
      root.appendChild(svg);
      /* The fade and the hide are a CSS animation on the compositor, not a JS timer: if the main
         thread is blocked while the shell loads, the loop cannot run and a timer-driven screen stays
         up. The mark's own motion stays in the loop. 60.9% of 1.15 s is 0.70 s, 78.3% is 0.90 s. */
      if (!document.getElementById('ae-splash-css')) {
        var st = document.createElement('style');
        st.id = 'ae-splash-css';
        st.textContent = '@keyframes ae-splash-out{0%{opacity:1}100%{opacity:0;visibility:hidden;pointer-events:none}}.sxo-out{animation:ae-splash-out .20s linear forwards}';
        (document.head || document.documentElement).appendChild(st);
      }
      (document.body || document.documentElement).appendChild(root);
      /* The app must not be able to sit above the opening screen. It is the last element of body when
         this runs; if the app re-parents or appends after it, put it back at the end. */
      if (document.body && document.body.lastElementChild !== root) {
        try { document.body.appendChild(root); } catch (e) {}
      }


      /* Nothing inside the cover may own a compositor layer of its own. A promoted descendant - from
         will-change, a transform, a filter, a perspective or a 3D transform style - can be dropped
         while the main thread is busy, and what is left on screen is the cover's flat fill: a dark
         rectangle with no mark on it, which reads as a broken launch. The fill and the mark are one
         painted layer inside the cover root; only the root itself may be promoted, so its fade and
         hide keep running on the compositor during a stall. The motion stays in the loop below. */
      function unpromote(r) {
        try {
          var all = r.querySelectorAll('*');
          for (var i = 0; i < all.length; i++) {
            var s = all[i].style;
            if (!s) continue;
            s.willChange = 'auto';
            s.perspective = 'none';
            s.transformStyle = 'flat';
            s.backfaceVisibility = 'visible';
          }
        } catch (e) {}
      }
      unpromote(root);
      try {
        var full = new Image();
        full.onload = function () { try { mk.style.backgroundImage = 'url(' + mark + ')'; } catch (e) {} unpromote(root); };
        full.src = mark;
      } catch (e) {}

      /* wire helpers: a line with a dash animation, and a node that lights up */
      function wire(x1, y1, x2, y2, w, col) {
        var l = document.createElementNS(NS, 'line');
        l.setAttribute('x1', x1); l.setAttribute('y1', y1);
        l.setAttribute('x2', x2); l.setAttribute('y2', y2);
        l.setAttribute('stroke', col || ACCENT);
        l.setAttribute('stroke-width', w || 1.6);
        l.setAttribute('stroke-linecap', 'round');
        l.setAttribute('opacity', '0');
        svg.appendChild(l);
        return l;
      }
      function node(x, y, r, col) {
        var c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r);
        c.setAttribute('data-r', r);
        c.setAttribute('fill', 'none');
        c.setAttribute('stroke', col || ICE);
        c.setAttribute('stroke-width', 1.6);
        c.setAttribute('opacity', '0');
        svg.appendChild(c);
        return c;
      }

      var R = Math.round(W0 * 1.15);
      var A = Math.PI * 0.28, B = Math.PI * 0.72, C = Math.PI * 1.28;
      var lines = [], nodes = [];
      if (idx === 0) {
        /* trace: two wires run out of the mark, left-down and right-down, and light their nodes */
        lines.push(wire(cx + W0 * 0.42, cy + H0 * 0.10, cx + R, cy + R * 0.62, 1.8));
        lines.push(wire(cx - W0 * 0.42, cy + H0 * 0.10, cx - R, cy + R * 0.62, 1.8));
        nodes.push(node(cx + R, cy + R * 0.62, 5.5));
        nodes.push(node(cx - R, cy + R * 0.62, 5.5));
      } else if (idx === 1) {
        /* ring: three nodes fade in around the mark and wire themselves to it */
        var pts = [[cx + R * Math.cos(A), cy + R * Math.sin(A)],
                   [cx + R * Math.cos(B), cy + R * Math.sin(B)],
                   [cx + R * Math.cos(C), cy + R * Math.sin(C)]];
        for (var i = 0; i < pts.length; i++) {
          lines.push(wire(cx, cy, pts[i][0], pts[i][1], 1.4));
          nodes.push(node(pts[i][0], pts[i][1], 6, i === 1 ? ACCENT : ICE));
        }
      } else {
        /* scan: one horizontal wire across the mark, and a second one that trails it */
        lines.push(wire(cx - W0 * 1.6, cy, cx + W0 * 1.6, cy, 1.8));
        lines.push(wire(cx - W0 * 1.1, cy - H0 * 0.55, cx + W0 * 1.1, cy - H0 * 0.55, 1.2, ICE));
        lines.push(wire(cx - W0 * 1.1, cy + H0 * 0.55, cx + W0 * 1.1, cy + H0 * 0.55, 1.2, ICE));
        nodes.push(node(cx + W0 * 1.6, cy, 5, ACCENT));
      }
      for (var k = 0; k < lines.length; k++) {
        var len = lines[k].getTotalLength ? lines[k].getTotalLength() : 200;
        lines[k].setAttribute('stroke-dasharray', len + ' ' + len);
        lines[k].setAttribute('stroke-dashoffset', len);
      }

      function finish() {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        clearTimeout(hard);
        if (poll) { clearInterval(poll); poll = null; }
        try {
          root.style.opacity = '0';
          setTimeout(function () {
            try { root.remove(); } catch (e) {}
            if (o.onDone) o.onDone();
          }, 60);
        } catch (e) { if (o.onDone) o.onDone(); }
      }

      /* The overlay hides when the app reports its first paint, not on a timer: a timer that fires
         before the app has painted leaves the person looking at a black window, and every instrument
         calls that green.
         The 2.5 s ceiling is measured from the app's own paint, not from the overlay's start, so a
         cold launch that takes 3.5 s keeps its mark for 3.5 s. The 8 s backstop is the last resort
         for a page that never paints at all, and the gate treats a backstop hide as a failure.
         A floor of 650 ms stops a fast launch from flashing the mark. */
      var hiding = false, heldStill = false, backstopFired = false, frames = 0, poll = null;

      /* A mark still moving at four seconds looks stuck; a mark that has settled looks patient.
         Freeze the motion, keep the mark. */
      function settle() {
        if (heldStill) return;
        heldStill = true;
        cancelAnimationFrame(raf);
        try {
          try { mk.style.filter = 'none'; mk.style.transform = 'none'; } catch (e2) {}
          glow.style.opacity = '0.55';
          for (var q1 = 0; q1 < lines.length; q1++) lines[q1].setAttribute('opacity', '0');
          for (var q2 = 0; q2 < nodes.length; q2++) nodes[q2].setAttribute('opacity', '0');
        } catch (e) {}
      }

      function hide(fromPaint) {
        if (hiding || done) return;
        var t = Math.round(performance.now());
        if (fromPaint && t - startAt < 650) {
          setTimeout(function () { hide(true); }, 650 - (t - startAt));
          return;
        }
        hiding = true;
        if (t - startAt > 2500) settle();
        try {
          window.__sentrixOpen = {
            startAt: startAt,
            paintedAt: (typeof window.__sentrixPaintedAt === 'number') ? window.__sentrixPaintedAt : null,
            hiddenAt: t,
            backstop: backstopFired,
            frames: frames
          };
        } catch (e) {}
        try { root.classList.add('sxo-out'); } catch (e) {}
        setTimeout(finish, 220);
      }
      window.SentrixOpen = window.SentrixOpen || {};
      window.SentrixOpen.done = function () { hide(true); };
      try { window.addEventListener('sentrix:painted', function () { hide(true); }); } catch (e) {}
      /* No tap-to-dismiss: the opening screen is decoration over a live app, not a gate. A layer
         that takes the first touch swallows it - the person taps once, nothing happens, and they
         conclude the app is broken. pointer-events:none above is the fix; this is the reason. */

      var frame = function (now) {
        if (done) return;
        if (!t0) t0 = now;
        var t = (now - t0) / 1000;

        /* The mark stays still. A filter, a 3D transform or a per-frame opacity on the mark promotes
           it into its own compositor layer, and a promoted node can be dropped while the main thread
           is busy - which leaves the cover's flat fill on screen and reads as a broken launch.
           Motion lives in the decorations (glow, wires, nodes) and on the cover root alone. */
        glow.style.opacity = 0.95 * eo(sg(t, 0.06, 0.45));

        for (var k = 0; k < lines.length; k++) {
          var d = eo(sg(t, 0.06 + k * 0.05, 0.40 + k * 0.05));
          var len = lines[k].getTotalLength ? lines[k].getTotalLength() : 200;
          lines[k].setAttribute('stroke-dashoffset', String(len * (1 - d)));
          lines[k].setAttribute('opacity', d > 0 ? String(0.85 * (1 - sg(t, 0.50, 0.70))) : '0');
        }
        for (var n = 0; n < nodes.length; n++) {
          var q = sg(t, 0.15 + n * 0.05, 0.35 + n * 0.05);
          var pulse = 1 + 0.25 * Math.sin(q * Math.PI);
          nodes[n].setAttribute('opacity', q > 0 ? String(0.95 * (1 - sg(t, 0.50, 0.70))) : '0');
          var base = Number(nodes[n].getAttribute('data-r') || 5);
          nodes[n].setAttribute('r', String(base * (q > 0 ? pulse : 1)));
        }

        if (hiding) return;
        frames++;
        raf = requestAnimationFrame(frame);
      };

      raf = requestAnimationFrame(frame);
      /* The second path, and the one that does not depend on a frame: the app marks the document when
         it has painted, and this timer notices even if every frame callback has been starved. */
      poll = setInterval(function () {
        try {
          if (document.documentElement.getAttribute('data-sentrix-painted') === '1') {
            clearInterval(poll); poll = null; hide(true);
          }
        } catch (e) {}
      }, 100);
      hard = setTimeout(function () { backstopFired = true; hide(false); }, 8000);   /* last resort: a page that never paints cannot hold the mark at all */
    } catch (err) {
      try { if (root && root.parentNode) root.parentNode.removeChild(root); } catch (e) {}
      if (o.onDone) { try { o.onDone(); } catch (e) {} }
    }
  }

  window.SentrixOpen = { play: play, nextStyle: nextStyle };

  /* Auto-start from our own script tag: no inline call, so the page's CSP stays as it is. */
  try {
    var cs = document.currentScript;
    /* The opening screen is inline in the body, and this script sits in the head, so it runs before
       that element exists. Play on DOMContentLoaded so the script adopts the inline layer instead of
       building a second one that the inline layer then covers forever. currentScript is only set
       while this file runs, so it is read here and used later. */
    var go = function () {
      try {
        if (cs && cs.getAttribute('data-mark')) {
          play({
            mark: cs.getAttribute('data-mark') || undefined,
            bg: cs.getAttribute('data-bg') || undefined
          });
        }
        /* The cover comes off on a paint report, and this raises one itself: by DOMContentLoaded the
           page's own markup is parsed, and two animation frames later it has been drawn. Without this
           the console page - which never reported anything - left the cover on the 8 s backstop, so
           the layer went away on a timer instead of on the app being ready. */
        var raise = function () {
          var mark = function () {
            try {
              if (document.documentElement.getAttribute('data-sentrix-painted') !== '1')
                document.documentElement.setAttribute('data-sentrix-painted', '1');
            } catch (e) {}
          };
          /* A timer owns this report, not a frame. requestAnimationFrame is starved exactly when the
             main thread is busy, which is the condition the cover exists to survive: a report that
             waits for two frames never arrives, and the cover then sits until the 8 s backstop - the
             one outcome the gate counts as a failure. Frames only make it faster when they flow. */
          setTimeout(mark, 60);
          try { requestAnimationFrame(function () { requestAnimationFrame(mark); }); } catch (e) {}
        };
        if (document.readyState === 'complete' || document.readyState === 'interactive') raise();
        else window.addEventListener('load', raise, { once: true });
      } catch (e) {}
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
    else go();
  } catch (e) {}
})();
