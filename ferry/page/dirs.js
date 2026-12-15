/* FERRY by DATUM - the three directions he adopted.
 *
 *   radar    الرادار    a circular transfer dial: the current file in the middle, an accent arc for
 *                       progress, the numbers on the ring, the file row under it
 *   station  المحطة     QR first: this device's code big enough to scan, then the files to choose
 *   tray     الصينية     the wordmark, what the app is for, then the list and the two actions
 *
 * Every number on all three comes from the engine: /api/info, /api/transfers, /api/share, and the
 * page's own queue for what is moving right now. Nothing is a mock, so a block with nothing to show
 * says so in one line rather than drawing a row that did not happen.
 */
(function (root) {
  'use strict';

  var DIRS = ['radar', 'station', 'tray'];
  var current = 'radar';
  // the phases screen can be the one on the page instead of a direction, so this one paints only
  // while it is the screen that is showing: two renderers writing one host would flicker
  var active = false, mounted = false;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function A() { return root.FerryApp || {}; }
  function T(k, v) { var t = A().T; return t ? t(k, v) : k; }
  function bytes(n) { var f = A().fmtBytes; return f ? f(n) : String(n || 0); }
  function press(id) {
    var n = document.getElementById(id);
    if (n) n.click();
  }
  function ago(ms) {
    var s = Math.max(1, Math.round((Date.now() - ms) / 1000));
    if (s < 60) return s + 's';
    if (s < 3600) return Math.round(s / 60) + 'm';
    if (s < 86400) return Math.round(s / 3600) + 'h';
    return Math.round(s / 86400) + 'd';
  }
  function info() { return (A().state && A().state.info) || {}; }
  function transfers() { return (A().state && A().state.transfers) || []; }
  function queue() { return (A().state && A().state.queue) || []; }
  function live() {
    var q = queue();
    for (var i = 0; i < q.length; i++) if (q[i].status === 'sending') return q[i];
    for (var j = 0; j < q.length; j++) if (q[j].status === 'waiting') return q[j];
    return null;
  }
  function pctOf(it) { return it && it.size ? Math.min(100, (it.sent / it.size) * 100) : 0; }
  function addr() {
    var i = info();
    var a = (i.addresses && i.addresses.length) ? i.addresses[0].url : '';
    return a ? a.replace(/\/$/, '') : '';
  }
  function lastRow() {
    var t = transfers();
    return t.length ? t[t.length - 1] : null;
  }

  /* the file row 03/04 gave us, used inside every direction that shows a list */
  function fileRow(name, metaBits, pct, extra) {
    var row = el('div', 'dr-row');
    var rail = el('div', 'dr-rail'); rail.appendChild(el('span', 'dr-dot'));
    var body = el('div', 'dr-body');
    body.appendChild(el('div', 'dr-name', name));
    body.appendChild(el('div', 'dr-meta', metaBits.filter(Boolean).join(' · ')));
    if (pct != null) {
      var track = el('div', 'dr-track'); var fill = el('div', 'dr-fill');
      fill.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
      track.appendChild(fill); body.appendChild(track);
    }
    row.appendChild(rail); row.appendChild(body);
    if (extra) row.appendChild(extra);
    return row;
  }

  function iconBtn(glyph, label, act) {
    var b = el('button', 'dr-iconbtn'); b.type = 'button'; b.setAttribute('aria-label', label);
    b.innerHTML = glyph;
    b.addEventListener('click', act);
    return b;
  }
  var I = {
    plus: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    folder: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M3.5 7.5h6l1.6 2h9.4v8.2a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    code: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="3.5" y="3.5" width="7" height="7" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 3.6 19 6.1v5.7c0 4.1-2.9 7.2-7 8.3-4.1-1.1-7-4.2-7-8.3V6.1z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    doc: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 3.5h7l5 5v12H6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M13 3.5v5h5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
  };

  function primary(label, act, row) {
    var b = el('button', 'dr-btn dr-btn-primary', label); b.type = 'button';
    if (row) b.setAttribute('data-row', row);
    b.addEventListener('click', act); return b;
  }
  function secondary(label, act, row) {
    var b = el('button', 'dr-btn dr-btn-ghost', label); b.type = 'button';
    if (row) b.setAttribute('data-row', row);
    b.addEventListener('click', act); return b;
  }
  function showCode() {
    var q = document.getElementById('btnQr'); if (q) q.click();
  }

  /* The camera button, for real.
   *
   * The decoder is the platform's own - BarcodeDetector, which is native in Chrome and in Android's
   * WebView - rather than a decoder written here and shipped: a hand-rolled one that misreads a code
   * once is worse than none. Where the platform has no BarcodeDetector the button says so and does
   * nothing, which is the honest thing for a control that cannot work, and where the camera is
   * refused the same sentence appears with the reason.
   *
   * The camera is opened only when this is pressed, and the stream is stopped the moment the sheet
   * closes: a scan is a deliberate act, not something the app does in the background. */
  function canScan() {
    try { return !!(window.BarcodeDetector && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
    catch (e) { return false; }
  }

  function scanQR() {
    var A_ = A();
    if (!canScan()) { if (A_.toast) A_.toast(T('noScanner')); return; }
    var overlay = el('div', 'scan-ov');
    var box = el('div', 'scan-box');
    var video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.muted = true;
    /* The square is made by a wrapper with padding, not by aspect-ratio: the phone's WebView is
     * older than that property and would collapse the video to nothing. */
    var vwrap = document.createElement('div');
    vwrap.className = 'vidwrap';
    vwrap.appendChild(video);
    box.appendChild(vwrap);
    var note = el('div', 'scan-note', T('scanHint'));
    box.appendChild(note);
    var close = el('button', 'dr-btn dr-btn-ghost scan-close', T('cancel'));
    close.type = 'button';
    box.appendChild(close);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    var stream = null, stopped = false, detector = null;
    function stop() {
      stopped = true;
      try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      try { overlay.parentNode && overlay.parentNode.removeChild(overlay); } catch (e) {}
    }
    close.addEventListener('click', stop);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) stop(); });

    try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
      stream = s;
      video.srcObject = s;
      return video.play();
    }).then(function () {
      function tick() {
        if (stopped) return;
        detector.detect(video).then(function (codes) {
          if (stopped) return;
          if (codes && codes.length) {
            var text = (codes[0].rawValue || '').trim();
            stop();
            if (/^https?:\/\//i.test(text)) {
              // a FERRY address is the other device's server: open it and the transfer list is there
              if (A_.toast) A_.toast(text);
              try { location.href = text; } catch (e) {}
            } else if (A_.toast) {
              A_.toast(T('notACode'));
            }
            return;
          }
          setTimeout(tick, 250);
        }).catch(function () { if (!stopped) setTimeout(tick, 400); });
      }
      tick();
    }).catch(function () {
      note.textContent = T('noCamera');
    });
  }

  /* ---------------------------------------------------------------- radar */
  function renderRadar(host) {
    var it = live(), pct = pctOf(it), last = lastRow();
    var wrap = el('div', 'dr dr-radar');

    var dial = el('div', 'rd-dial');
    var ring = el('div', 'rd-ring');
    // the ring is SVG: a conic-gradient is dropped without a word on a WebView older than Chrome
    // 69, and a progress ring with no arc in it looks like a dial with nothing in it
    if (root.FerryDial && root.FerryDial.ring) {
      ring.appendChild(root.FerryDial.ring({ size: 290, stroke: 35, pct: pct, ticks: true, cap: false }));
    }
    var inner = el('div', 'rd-inner');
    // the centre always invites the action; a dial that says "Done" is a dial with nothing to do
    inner.appendChild(el('div', 'rd-file', it ? it.name : T('chooseFiles')));
    inner.appendChild(el('div', 'rd-state', it
      ? (it.status === 'sending' ? T('moving') : T('waiting'))
      : (last ? T('lastWas') + ' ' + last.name : T('idle'))));
    inner.className += ' rd-entry';
    inner.setAttribute('data-row', 'files');
    inner.setAttribute('role', 'button');
    inner.setAttribute('tabindex', '0');
    inner.addEventListener('click', function () { if (!live()) press('btnFiles'); });
    ring.appendChild(inner);
    // the numbers on the ring: speed, time left, how many are queued
    var pills = el('div', 'rd-pills');
    if (it) {
      if (it.rate > 0) pills.appendChild(el('span', 'rd-pill', bytes(it.rate) + '/s'));
      if (it.rate > 0 && it.size > it.sent) pills.appendChild(el('span', 'rd-pill', Math.max(1, Math.round((it.size - it.sent) / it.rate)) + 's'));
    }
    var qn = queue().filter(function (x) { return x.status === 'sending' || x.status === 'waiting'; }).length;
    pills.appendChild(el('span', 'rd-pill', qn + ' ' + T('filesWord')));
    ring.appendChild(pills);
    dial.appendChild(ring);

    var plus = iconBtn(I.plus, T('chooseFiles'), function () { press('btnFiles'); });
    plus.className = 'rd-plus'; dial.appendChild(plus);
    var left = el('div', 'rd-left');
    left.appendChild(iconBtn(I.folder, T('chooseFolder'), function () { press('btnFolder'); }));
    left.appendChild(iconBtn(I.shield, T('accessTitle'), function () { press('btnPerm'); }));
    dial.appendChild(left);
    var right = el('div', 'rd-right');
    right.appendChild(iconBtn(I.code, T('showQr'), showCode));
    dial.appendChild(right);
    wrap.appendChild(dial);

    var card = el('div', 'dr-card');
    if (it) {
      card.appendChild(fileRow(it.name, [bytes(it.sent) + ' / ' + bytes(it.size),
        it.rate > 0 ? bytes(it.rate) + '/s' : '', T('moving')], pct,
        el('div', 'dr-pct', Math.round(pct) + '%')));
    } else if (last) {
      card.appendChild(fileRow(last.name, [bytes(last.size), last.at ? ago(last.at) : '', T('doneWord')], null,
        el('div', 'dr-chip', T('doneWord'))));
    } else {
      card.appendChild(el('div', 'dr-empty', T('nothingYet')));
    }
    wrap.appendChild(card);

    // the dial's centre is the entry, so the row under the card is the two secondary actions and
    // never repeats its words. One action, one name, on every direction.
    var acts = el('div', 'dr-acts');
    if (it) {
      acts.appendChild(primary(T('stopServing'), function () {
        var x = document.querySelector('#queue .row .x-btn'); if (x) x.click();
      }));
      acts.appendChild(secondary(T('resumeWord'), function () {
        var y = document.querySelector('#queue .row .x-btn'); if (y) y.click();
      }));
    } else {
      acts.appendChild(secondary(T('showMine'), showCode));
      acts.appendChild(secondary(T('chooseFolder'), function () { press('btnFolder'); }, 'folder'));
    }
    wrap.appendChild(acts);
    host.appendChild(wrap);
  }

  /* ---------------------------------------------------------------- station */
  function renderStation(host) {
    var wrap = el('div', 'dr dr-station');
    var a = addr();

    var qrCard = el('div', 'dr-card');
    qrCard.appendChild(el('div', 'dr-cardhead', T('scanCode')));
    var panel = el('div', 'st-qr');
    var holder = el('div', 'st-qr-inner');
    panel.appendChild(holder);
    qrCard.appendChild(panel);
    if (a) qrCard.appendChild(el('div', 'st-addr', a));
    wrap.appendChild(qrCard);

    var listCard = el('div', 'dr-card');
    // the card is what this device already offers; the button is how you add to it. Two different
    // things, so two different names - "Choose files" was on both.
    listCard.appendChild(el('div', 'dr-cardhead', T('offeredTitle')));
    var box = el('div', 'st-list');
    box.appendChild(el('div', 'st-empty', T('shareEmpty')));
    listCard.appendChild(box);
    wrap.appendChild(listCard);

    var acts = el('div', 'dr-acts');
    // the code is already on this screen, so the second action is the scanner - and where a
    // platform cannot scan, the button says that instead of offering the same code twice
    acts.appendChild(primary(T('chooseFiles'), function () { press('btnFiles'); }, 'files'));
    acts.appendChild(secondary(T('scanTitle'), canScan() ? scanQR : function () {
      if (A().toast) A().toast(T('noScanner'));
    }));
    wrap.appendChild(acts);
    host.appendChild(wrap);

    // the QR is drawn by the page's own renderer, at the size this panel gives it
    try { if (A().drawQR) A().drawQR(holder, a || location.href, 190); } catch (e) {}

    // the files this device offers, each a real row with a real checkbox
    A().getJSON('/api/share', function (err, data) {
      var files = (!err && data && data.files) || [];
      box.innerHTML = '';
      if (!files.length) { box.appendChild(el('div', 'st-empty', T('shareEmpty'))); return; }
      var all = el('label', 'st-all');
      var cbAll = el('input'); cbAll.type = 'checkbox';
      all.appendChild(cbAll); all.appendChild(el('span', null, T('selectAll')));
      box.appendChild(all);
      var boxes = [];
      cbAll.addEventListener('change', function () {
        boxes.forEach(function (b) { b.checked = cbAll.checked; });
      });
      files.forEach(function (f) {
        var row = el('label', 'st-row');
        var cb = el('input'); cb.type = 'checkbox'; boxes.push(cb);
        row.appendChild(cb);
        var body = el('div', 'st-body');
        body.appendChild(el('div', 'st-name', f.name));
        body.appendChild(el('div', 'st-meta', bytes(f.size)));
        row.appendChild(body);
        box.appendChild(row);
      });
    });

    // what is moving right now, with the amount and a bar
    var it = live();
    if (it) {
      var prog = el('div', 'st-prog');
      prog.appendChild(el('div', 'st-prog-top', bytes(it.sent) + ' / ' + bytes(it.size)));
      var tr = el('div', 'dr-track'); var fl = el('div', 'dr-fill');
      fl.style.width = pctOf(it).toFixed(1) + '%'; tr.appendChild(fl);
      prog.appendChild(tr);
      listCard.appendChild(prog);
    }
  }

  /* ---------------------------------------------------------------- tray */
  function renderTray(host) {
    var wrap = el('div', 'dr dr-tray');
    var head = el('div', 'tr-head');
    head.appendChild(el('h1', 'tr-title', T('trayTitle')));
    head.appendChild(el('p', 'tr-sub', T('traySub')));
    wrap.appendChild(head);

    var list = el('div', 'dr-card tr-list');
    var rows = [];
    queue().forEach(function (it) {
      rows.push(fileRow(it.name, [bytes(it.size), it.status === 'sending' ? T('moving') : T('waiting')],
        it.status === 'sending' ? pctOf(it) : null,
        el('div', 'dr-chip ' + (it.status === 'sending' ? 'is-on' : ''), it.status === 'sending' ? T('moving') : T('waiting'))));
    });
    transfers().slice(-6).reverse().forEach(function (t) {
      rows.push(fileRow(t.name, [bytes(t.size), t.at ? ago(t.at) : ''], null, el('div', 'dr-chip is-done', T('doneWord'))));
    });
    if (!rows.length) list.appendChild(el('div', 'dr-empty', T('nothingYet')));
    rows.forEach(function (r) { list.appendChild(r); });
    wrap.appendChild(list);

    var drop = el('div', 'tr-drop', T('dropHint'));
    wrap.appendChild(drop);

    var acts = el('div', 'dr-acts dr-acts-stack');
    acts.appendChild(primary(T('chooseFiles'), function () { press('btnFiles'); }, 'files'));
    acts.appendChild(secondary(T('scanTitle'), canScan() ? scanQR : function () {
      if (A().toast) A().toast(T('noScanner'));
    }));
    wrap.appendChild(acts);
    host.appendChild(wrap);
  }

  var RENDER = { radar: renderRadar, station: renderStation, tray: renderTray };

  function paint() {
    var host = document.getElementById('dirHost');
    if (!host || !active) return;
    // nothing moving means no status line about moving: a toast outlives its truth otherwise
    try { if (!live() && A().hideToast) A().hideToast(); } catch (e) {}
    host.innerHTML = '';
    (RENDER[current] || renderRadar)(host);
    // a direction redraws every few seconds, so the positions the gate holds have to be refreshed
    // with it: otherwise it presses where the last frame's control used to be
    try { var A_ = A(); if (A_.reportRects) setTimeout(A_.reportRects, 60); } catch (e) {}
  }

  function setDir(name) {
    if (DIRS.indexOf(name) < 0) name = 'radar';
    current = name;
    try { localStorage.setItem('ferry.dir', name); } catch (e) {}
    paint();
  }

  function mount() {
    var asked = '';
    try {
      var m = /[?&]dir=(radar|station|tray)/.exec(location.search || '');
      if (m) asked = m[1];
      if (!asked) asked = localStorage.getItem('ferry.dir') || '';
    } catch (e) {}
    current = DIRS.indexOf(asked) >= 0 ? asked : 'radar';
    if (mounted) { paint(); return; }
    mounted = true;
    paint();
    setInterval(function () { if (!document.hidden) paint(); }, 3000);
  }

  function setActive(v) {
    active = !!v;
    if (active) paint();
  }

  root.FerryDirs = {
    mount: mount, set: setDir, get: function () { return current; }, dirs: DIRS, paint: paint,
    setActive: setActive
  };
})(window);
