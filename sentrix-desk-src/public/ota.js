/* DATUM in-app update card for IDENT. Talks to window.aethonUpdater (Electron preload).
   It renders its own card and calls the native side; no console code is touched. */
(function () {
  if (window.__aethonOtaLoaded) return;
  window.__aethonOtaLoaded = true;

  var LANG = (function () {
    try {
      var d = document.documentElement.lang;
      if (d) return String(d).slice(0, 2).toLowerCase();
    } catch (e) {}
    try {
      var l = localStorage.getItem('sx-lang') || localStorage.getItem('sx-tl') || localStorage.getItem('aethon_lang') || 'en';
      return String(l).slice(0, 2).toLowerCase();
    } catch (e) { return 'en'; }
  })();
  var AR = LANG === 'ar';
  var T = {
    title: AR ? 'تحديث متاح' : 'Update available',
    body: AR ? 'الإصدار {v} جاهز. يُثبَّت داخل التطبيق بدون تحميل جديد.' : 'Version {v} is ready. It installs inside the app, no new download.',
    now: AR ? 'تحديث الآن' : 'Update now',
    later: AR ? 'لاحقاً' : 'Later',
    downloading: AR ? 'جارٍ التحميل' : 'Downloading',
    failed: AR ? 'تعذّر التحديث. حاول لاحقاً.' : 'Update failed. Try again later.',
    ready: AR ? 'اكتمل التحديث، سيُعاد التشغيل.' : 'Update downloaded. Restarting to finish.'
  };

  var card = null, pending = null;

  function build() {
    if (card) return card;
    var d = document.createElement('div');
    d.id = 'aethonOtaCard';
    d.setAttribute('dir', AR ? 'rtl' : 'ltr');
    d.style.cssText = [
      'position:fixed', 'bottom:18px', AR ? 'left:18px' : 'right:18px', 'z-index:2147483000',
      'width:min(340px,calc(100vw - 36px))', 'box-sizing:border-box',
      'background:linear-gradient(180deg,#0d1224,#070a12)', 'color:#eef1fa',
      'border:1px solid rgba(91,124,250,.38)', 'border-radius:14px', 'padding:16px 16px 14px',
      'box-shadow:0 18px 50px rgba(0,0,0,.6)', 'font:400 13px/1.45 "Helvetica Neue","Segoe UI",system-ui,sans-serif',
      'display:none'
    ].join(';');
    d.innerHTML = '<div style="font:600 14px/1.3 inherit;letter-spacing:.02em;margin:0 0 6px">' + T.title + '</div>' +
      '<div data-msg style="color:#9aa4bd;margin:0 0 12px"></div>' +
      '<div data-bar style="height:4px;border-radius:4px;background:rgba(91,124,250,.18);overflow:hidden;margin:0 0 12px;display:none"><i style="display:block;height:100%;width:0%;background:#5b7cfa;transition:width .25s"></i></div>' +
      '<div style="display:flex;gap:8px;justify-content:' + (AR ? 'flex-start' : 'flex-end') + '">' +
      '<button data-later style="background:transparent;color:#9aa4bd;border:1px solid rgba(91,124,250,.28);border-radius:9px;padding:8px 12px;font:inherit;cursor:pointer">' + T.later + '</button>' +
      '<button data-now style="background:#5b7cfa;color:#080c18;border:0;border-radius:9px;padding:8px 14px;font:600 13px/1 inherit;cursor:pointer">' + T.now + '</button>' +
      '</div>';
    document.body.appendChild(d);
    d.querySelector('[data-later]').onclick = function () { hide(); };
    d.querySelector('[data-now]').onclick = function () { start(); };
    card = d;
    return d;
  }

  function setMsg(text) { if (card) card.querySelector('[data-msg]').textContent = text; }
  function setProgress(pct, label) {
    if (!card) return;
    var bar = card.querySelector('[data-bar]');
    bar.style.display = 'block';
    bar.querySelector('i').style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (label) setMsg(label);
  }
  function hide() { if (card) card.style.display = 'none'; }

  function show(v) {
    build();
    setMsg(T.body.replace('{v}', v || ''));
    card.querySelector('[data-bar]').style.display = 'none';
    card.querySelector('[data-now]').style.display = '';
    card.querySelector('[data-later]').style.display = '';
    card.style.display = 'block';
  }

  function retry() {
    if (!card) return;
    card.querySelector('[data-now]').style.display = '';
    card.querySelector('[data-later]').style.display = '';
  }

  function start() {
    build();
    card.querySelector('[data-now]').style.display = 'none';
    card.querySelector('[data-later]').style.display = 'none';
    setProgress(0, T.downloading + ' 0%');
    if (window.aethonUpdater) {
      window.aethonUpdater.apply().then(function (r) {
        if (r && r.ok) { setProgress(100, T.ready); }
        else { setProgress(0, T.failed); retry(); }
      }).catch(function () { setProgress(0, T.failed); retry(); });
    } else {
      setProgress(0, T.failed); retry();
    }
  }

  window.__aethonOtaState = function (json) {
    var s = {};
    try { s = typeof json === 'string' ? JSON.parse(json) : (json || {}); } catch (e) { s = {}; }
    if (pending) { var cb = pending; pending = null; cb(s); return; }
    if (s.state === 'progress') { setProgress(s.pct || 0, (s.label || T.downloading) + ' ' + Math.round(s.pct || 0) + '%'); return; }
    if (s.state === 'applied') { setProgress(100, T.ready); return; }
    if (s.state === 'error') { setProgress(0, T.failed); retry(); return; }
    if (s.state === 'available') { show(s.version); return; }
  };

  /* A MANUAL CHECK, BECAUSE THE CARD IS THE PERSON ASKING. The app checks on startup, and that check sets the
     cooldown the updater honours; a bare check() from this card therefore answers
     {"skipped":true,"why":"checked-recently"} and the card stays hidden. Measured on the Windows self-update
     sweep 51281462289: the app's log said "offering 2.2.86" twice while the proof found no visible control for
     120 s, so a person who opened the app at the wrong moment was never shown the offer at all. The card asks
     as a manual check, which is what it is: someone is looking at the screen. */
  function check(cb) {
    var done = cb || function () {};
    if (window.aethonUpdater) {
      window.aethonUpdater.check({ manual: true }).then(function (r) { done(r || {}); }).catch(function () { done({}); });
    } else { done({}); }
  }

  if (window.aethonUpdater && window.aethonUpdater.onProgress) {
    window.aethonUpdater.onProgress(function (p) {
      if (p && typeof p.pct === 'number') setProgress(p.pct, T.downloading);
    });
  }

  function boot() {
    check(function (s) { if (s && s.available) show(s.version); });
    setInterval(function () {
      check(function (s) { if (s && s.available && card && card.style.display === 'none') show(s.version); });
    }, 6 * 60 * 60 * 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 1500);
})();
