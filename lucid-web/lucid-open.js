/* LUCID opening screen — the one screen between the launcher and the app.
 *
 * One screen, then the app. Nothing else plays before LUCID: no welcome panel, no second overlay,
 * no white frame. The first frame of this screen is the same picture as the Android launch drawable
 * (res/drawable-port-xxhdpi/splash.png): flat #06060d, the LUCID orb dead centre at 29.6% of the
 * short side, fully opaque. The native splash therefore hands over to this frame with no cut, and
 * the motion starts from that settled still — the mark never blinks out and comes back.
 *
 * LUCID's own identity, not a shared one: the orb is the mark, the palette is LUCID's violet
 * #7C5CFF with its cyan rim, and the motion is LUCID's aurora — the glow blooms behind the orb
 * while it grows, the orbit rings travel out, and a light sweep crosses the orb at the end.
 *
 * Three motion styles, rotated on every open (rise, pulse, tilt) — the user's choice, 2026-11-30:
 * "احنا نعمل التلاتة كل مرة تتغير".
 *
 * Never blocks: one tap skips, any error removes it, and a hard 4s timeout takes it away even if
 * the animation loop never runs. It keeps moving under prefers-reduced-motion by design (standing
 * rule), but it is shorter there.
 */
(function () {
  var STYLE_KEY = 'lucid.open.style';
  var COUNT = 3;

  /* The orb at 96px, inline: the mark is on screen in the very first web frame, with no wait for a
     network image to decode. The full-size webp replaces it as soon as it is ready. */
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

      var idx = (typeof o.style === 'number') ? o.style : nextStyle();
      var icon = o.icon || 'lucid-ball.webp';
      var BG = '#06060d';

      /* Geometry: identical to the Android launch drawable. */
      var S0 = Math.round(Math.min(innerWidth, innerHeight) * 0.296);
      var S1 = Math.round(S0 * 1.52);
      var DUR = calm ? 1.05 : 1.15;   /* motion + fade; shorter under prefers-reduced-motion */
      var FADE_AT = calm ? 0.60 : 0.70;   /* the compositor fade starts here */

      root = document.createElement('div');

      try {

        if (!document.getElementById('ae-splash-css')) {

          var st = document.createElement('style'); st.id = 'ae-splash-css';

          st.textContent = '@keyframes ae-splash-out{0%{opacity:1}100%{opacity:0;visibility:hidden;pointer-events:none}}';

          (document.head || document.documentElement).appendChild(st);

        }

      } catch (e) {}
      root.id = 'lucidopen';
      root.setAttribute('aria-hidden', 'true');
      root.style.cssText =
        'will-change:opacity;transform:translateZ(0);animation:ae-splash-out .20s linear ' + FADE_AT + 's forwards;position:fixed;inset:0;z-index:2147483000;background:' + BG +
        ';overflow:hidden;touch-action:manipulation;opacity:1;transition:opacity .40s ease;will-change:opacity';

      /* Aurora glow: violet, with LUCID's cyan rim as a second, smaller bloom. Both start at zero
         so the first frame is exactly the native splash, then bloom as the orb grows. */
      var glow = document.createElement('div');
      glow.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + (S1 * 3.1) + 'px;height:' + (S1 * 3.1) + 'px;margin:' +
        (-S1 * 1.55) + 'px 0 0 ' + (-S1 * 1.55) + 'px;border-radius:50%;opacity:0;pointer-events:none;' +
        'background:radial-gradient(circle,rgba(124,92,255,.42),rgba(124,92,255,.10) 46%,rgba(6,6,13,0) 68%)';

      var glow2 = document.createElement('div');
      glow2.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + (S1 * 1.9) + 'px;height:' + (S1 * 1.9) + 'px;margin:' +
        (-S1 * 0.95) + 'px 0 0 ' + (-S1 * 0.95) + 'px;border-radius:50%;opacity:0;pointer-events:none;' +
        'background:radial-gradient(circle,rgba(79,209,224,.20),rgba(79,209,224,0) 62%)';

      /* Orbit rings — thin, violet, travelling out from the mark. */
      var rings = [0, 1].map(function () {
        var r = document.createElement('div');
        r.style.cssText =
          'position:absolute;left:50%;top:50%;width:' + S0 + 'px;height:' + S0 + 'px;margin:' +
          (-S0 / 2) + 'px 0 0 ' + (-S0 / 2) + 'px;border-radius:50%;border:1.5px solid rgba(196,180,255,.55);' +
          'opacity:0;pointer-events:none';
        return r;
      });

      var box = document.createElement('div');
      box.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + S0 + 'px;height:' + S0 + 'px;margin:' +
        (-S0 / 2) + 'px 0 0 ' + (-S0 / 2) + 'px;perspective:' + (S0 * 3) + 'px;will-change:transform';

      /* The mark itself: settled, opaque, exactly the native splash frame. */
      var mark = document.createElement('div');
      mark.style.cssText =
        'position:absolute;inset:0;background:url(' + THUMB + ') center/contain no-repeat;opacity:1;' +
        'will-change:transform,filter;transform-origin:50% 50%';
      box.appendChild(mark);

      root.appendChild(glow);
      root.appendChild(glow2);
      rings.forEach(function (r) { root.appendChild(r); });
      root.appendChild(box);
      document.body.appendChild(root);

      /* Swap in the full-resolution orb once it decodes; same artwork, so nothing moves. */
      try {
        var full = new Image();
        full.onload = function () {
          try { mark.style.backgroundImage = 'url(' + icon + ')'; } catch (e) {}
        };
        full.src = icon;
      } catch (e) {}

      function finish() {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        clearTimeout(hard);
        try {
          root.style.opacity = '0';
          setTimeout(function () {
            try { root.remove(); } catch (e) {}
            if (o.onDone) o.onDone();
          }, 30);
        } catch (e) { if (o.onDone) o.onDone(); }
      }

      root.addEventListener('click', finish);
      root.addEventListener('touchstart', finish, { passive: true });

      var frame = function (now) {
        if (done) return;
        if (!t0) t0 = now;
        var t = (now - t0) / 1000;
        var grow = eio(sg(t, 0.18, 1.10));
        var S = S0 + (S1 - S0) * grow;
        var half = S / 2;

        box.style.width = S + 'px';
        box.style.height = S + 'px';
        box.style.margin = (-half) + 'px 0 0 ' + (-half) + 'px';

        if (idx === 0) {
          /* rise: the orb lifts and opens up while the aurora blooms behind it */
          mark.style.transform = 'translateY(' + (-S * 0.012 * grow) + 'px)';
          mark.style.filter = 'none';
          glow.style.opacity = 0.95 * eo(sg(t, 0.20, 1.05));
        } else if (idx === 1) {
          /* pulse: a short dip, then the orb opens out with a bright ring travelling off it */
          var dip = Math.sin(cl(sg(t, 0.10, 0.62), 0, 1) * Math.PI);
          mark.style.transform = 'scale(' + (1 - 0.075 * dip) + ')';
          mark.style.filter = 'brightness(' + (1 + 0.25 * dip) + ')';
          glow.style.opacity = 0.95 * eo(sg(t, 0.26, 1.05));
        } else {
          /* tilt: the orb turns in 3D, a light sweep crossing it */
          var tilt = Math.sin(cl(sg(t, 0.12, 1.10), 0, 1) * Math.PI);
          mark.style.transform = 'rotateY(' + (-24 * tilt) + 'deg) rotateX(' + (10 * tilt) + 'deg)';
          var sw = sg(t, 0.55, 1.15);
          mark.style.filter =
            'brightness(' + (1 + 1.05 * Math.sin(sw * Math.PI)) + ') saturate(' + (1 + 0.40 * Math.sin(sw * Math.PI)) + ')';
          glow.style.opacity = 0.95 * eo(sg(t, 0.34, 1.15));
        }

        glow2.style.opacity = 0.85 * eo(sg(t, 0.40, 1.18));

        for (var k = 0; k < rings.length; k++) {
          var q = sg(t, 0.26 + k * 0.16, 1.15 + k * 0.16);
          rings[k].style.opacity = (q > 0 && q < 1) ? (1 - q) * 0.7 : 0;
          rings[k].style.transform = 'scale(' + (0.99 + q * 1.32) + ')';
        }
        if (t >= DUR) { finish(); return; }
        raf = requestAnimationFrame(frame);
      };

      raf = requestAnimationFrame(frame);
      hard = setTimeout(finish, 4000);   /* safety: never block the app */
    } catch (err) {
      try { if (root && root.parentNode) root.parentNode.removeChild(root); } catch (e) {}
      if (o.onDone) { try { o.onDone(); } catch (e) {} }
    }
  }

  window.LUCIDOpen = { play: play, nextStyle: nextStyle };
})();
