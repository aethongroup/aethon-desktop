/* AETHON in-app update card for FORGE on Android. Talks to the AethonUpdater plugin.
   The card is drawn here, in the app's own palette, and never sends the user to the site. */
(function () {
  if (window.__aethonOtaLoaded) return;
  window.__aethonOtaLoaded = true;

  function plugin() {
    try {
      var a = window.AethonUpdate;
      if (!a) return null;
      return {
        check: function () { return JSON.parse(a.check()); },
        apply: function () { return JSON.parse(a.apply()); },
        addListener: function (ev, cb) {
          var t = setInterval(function () { var p = a.progress(); if (p >= 0) cb({ pct: p }); }, 400);
          return { remove: function () { clearInterval(t); } };
        }
      };
    } catch (e) { return null; }
  }

  var AR = (function () {
    try {
      var l = document.documentElement.lang || localStorage.getItem('lucid.lang') || localStorage.getItem('sx-lang') || 'en';
      return String(l).slice(0, 2).toLowerCase() === 'ar';
    } catch (e) { return false; }
  })();
  var T = {
    title: AR ? 'تحديث متاح' : 'Update available',
    body: AR ? 'الإصدار {v} جاهز. يُثبَّت داخل التطبيق بدون تحميل جديد.' : 'Version {v} is ready. It installs inside the app, no new download.',
    now: AR ? 'تحديث الآن' : 'Update now',
    later: AR ? 'لاحقاً' : 'Later',
    downloading: AR ? 'جارٍ التحميل' : 'Downloading',
    failed: AR ? 'تعذّر التحديث. حاول لاحقاً.' : 'Update failed. Try again later.',
    allow: AR ? 'اسمح بالتثبيت من FORGE ثم اضغط تحديث الآن مرة أخرى.' : 'Allow installs from FORGE, then tap Update now again.',
    ready: AR ? 'اكتمل التحديث، جارٍ التثبيت.' : 'Update downloaded. Opening the installer.'
  };

  var card = null;

  function build() {
    if (card) return card;
    var d = document.createElement('div');
    d.id = 'aethonOtaCard';
    d.setAttribute('dir', AR ? 'rtl' : 'ltr');
    d.style.cssText = [
      'position:fixed', 'bottom:18px', AR ? 'left:18px' : 'right:18px', 'z-index:2147483000',
      'width:min(340px,calc(100vw - 36px))', 'box-sizing:border-box',
      'background:linear-gradient(180deg,#12101f,#08060f)', 'color:#eeeaff',
      'border:1px solid rgba(120,130,255,.42)', 'border-radius:14px', 'padding:16px 16px 14px',
      'box-shadow:0 18px 50px rgba(0,0,0,.62)', 'font:400 13px/1.45 "Helvetica Neue","Segoe UI",system-ui,sans-serif',
      'display:none'
    ].join(';');
    d.innerHTML = '<div style="font:600 14px/1.3 inherit;letter-spacing:.02em;margin:0 0 6px">' + T.title + '</div>' +
      '<div data-msg style="color:#a79ec9;margin:0 0 12px"></div>' +
      '<div data-bar style="height:4px;border-radius:4px;background:rgba(120,130,255,.2);overflow:hidden;margin:0 0 12px;display:none"><i style="display:block;height:100%;width:0%;background:#a3e635;transition:width .25s"></i></div>' +
      '<div style="display:flex;gap:8px;justify-content:' + (AR ? 'flex-start' : 'flex-end') + '">' +
      '<button data-later style="background:transparent;color:#a79ec9;border:1px solid rgba(120,130,255,.3);border-radius:9px;padding:8px 12px;font:inherit;cursor:pointer">' + T.later + '</button>' +
      '<button data-now style="background:#a3e635;color:#0a0714;border:0;border-radius:9px;padding:8px 14px;font:600 13px/1 inherit;cursor:pointer">' + T.now + '</button>' +
      '</div>';
    document.body.appendChild(d);
    d.querySelector('[data-later]').onclick = function () { hide(); };
    d.querySelector('[data-now]').onclick = function () { start(); };
    card = d;
    return d;
  }

  function setMsg(t) { if (card) card.querySelector('[data-msg]').textContent = t; }
  function setProgress(pct, label) {
    if (!card) return;
    var bar = card.querySelector('[data-bar]');
    bar.style.display = 'block';
    bar.querySelector('i').style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (label) setMsg(label);
  }
  function hide() { if (card) card.style.display = 'none'; }

  function place() {
    if (!card) return;
    var vv = window.visualViewport || null;
    var vh = vv ? vv.height : window.innerHeight;
    card.style.position = 'fixed';
    card.style.top = 'auto';
    card.style.bottom = '18px';
    var r = card.getBoundingClientRect();
    if (r.width === 0 || r.top >= vh || r.bottom <= 0) {
      card.style.position = 'absolute';
      card.style.top = (window.scrollY + (vv ? vv.offsetTop : 0) + 12) + 'px';
      card.style.bottom = 'auto';
    }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', place);
    window.visualViewport.addEventListener('scroll', place);
  }

  function show(v) {
    build();
    setMsg(T.body.replace('{v}', v || ''));
    card.querySelector('[data-bar]').style.display = 'none';
    card.querySelector('[data-now]').style.display = '';
    card.querySelector('[data-later]').style.display = '';
    card.style.display = 'block';
    place();
  }

  function retry() {
    if (!card) return;
    card.querySelector('[data-now]').style.display = '';
    card.querySelector('[data-later]').style.display = '';
  }

  function start() {
    build();
    var p = plugin();
    if (!p) { setProgress(0, T.failed); retry(); return; }
    card.querySelector('[data-now]').style.display = 'none';
    card.querySelector('[data-later]').style.display = 'none';
    setProgress(0, T.downloading + ' 0%');
    var pr = null;
    try { pr = p.addListener('progress', function (e) { setProgress(e && e.pct ? e.pct : 0, T.downloading); }); } catch (e) {}
    Promise.resolve(p.apply()).then(function (r) {
      try { if (pr && pr.then) pr.then(function (h) { if (h && h.remove) h.remove(); }); } catch (e) {}
      if (r && r.ok) { setProgress(100, T.ready); return; }
      if (r && r.reason === 'permission') { setProgress(0, T.allow); retry(); return; }
      setProgress(0, T.failed); retry();
    }).catch(function () { setProgress(0, T.failed); retry(); });
  }

  window.__aethonOtaState = function (json) {
    var s = {};
    try { s = typeof json === 'string' ? JSON.parse(json) : (json || {}); } catch (e) { s = {}; }
    if (s.state === 'progress') { setProgress(s.pct || 0, (s.label || T.downloading) + ' ' + Math.round(s.pct || 0) + '%'); return; }
    if (s.state === 'applied') { setProgress(100, T.ready); return; }
    if (s.state === 'error') { setProgress(0, T.failed); retry(); return; }
    if (s.state === 'available') { show(s.version); return; }
  };

  function boot() {
    var p = plugin();
    if (!p) return;
    try { p.addListener('progress', function (e) { if (e && typeof e.pct === 'number') setProgress(e.pct, T.downloading); }); } catch (e) {}
    Promise.resolve(p.check()).then(function (r) {
      if (r && r.available) show(r.version);
    }).catch(function () {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1200); });
  else setTimeout(boot, 1200);
})();
