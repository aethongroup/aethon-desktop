/* FERRY by DATUM - the screen changes with the phase.
 *
 * He said it in one line: at search time the styles, at transfer time the transfer. So the app now
 * has two phases and each has its own view:
 *
 *   search    nothing is moving: this phone is serving, the dial is a radar, and every device that
 *             has ever moved something with it sits on the ring at its own address
 *   transfer  something is moving: a file, its numbers, and nothing else competing with them
 *
 * The two are separate renderers on purpose. The transfer phase is a registry - VIEWS below - so a
 * different transfer design is a new entry rather than a change inside the radar. The radar knows
 * nothing about what is drawn while a file moves, and the transfer view knows nothing about the
 * radar.
 *
 * Nothing on either screen is invented. Devices come from the transfer log's own "from" field,
 * which is the only place this app ever learns that another machine exists, and the numbers come
 * from the page's queue. A phone that has never been opened by another device shows the sentence
 * that says so rather than a ring of decoration.
 */
(function (root) {
  'use strict';

  var VIEWS = ['card'];       // transfer-phase designs; a picked one is added here by name
  var viewName = 'card';
  var current = 'search';
  var active = false, mounted = false;

  function A() { return root.FerryApp || {}; }
  function T(k, v) { var t = A().T; return t ? t(k, v) : k; }
  function bytes(n) { var f = A().fmtBytes; return f ? f(n) : String(n || 0); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function press(id) {
    var n = document.getElementById(id);
    if (n) n.click();
  }
  /* The one place that asks the app for the hotspot screen. It is a bridge call because only the
   * phone can open it; in a browser there is nothing to open, so the page says what the control
   * does instead of doing nothing and looking broken. */
  function openHotspot() {
    try {
      if (window.FerryNative && window.FerryNative.openHotspotSettings) { window.FerryNative.openHotspotSettings(); return; }
    } catch (e) {}
    if (A().toast) A().toast(T('openHotspot'));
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
  function waiting() {
    return queue().filter(function (x) { return x.status === 'waiting'; }).length;
  }
  function pctOf(it) { return it && it.size ? Math.min(100, (it.sent / it.size) * 100) : 0; }

  function addr() {
    var i = info();
    var a = (i.addresses && i.addresses.length) ? i.addresses[0].url : '';
    return a ? a.replace(/\/$/, '') : '';
  }
  function hostOf(url) {
    return String(url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  }
  /* The addresses the other phone can actually dial. The engine classifies every interface and says
   * which are reachable; this falls back to the old list for an engine that predates it, so an older
   * server on the same phone still shows an address instead of an empty screen. */
  function reachable() {
    var i = info();
    if (i.usable) return i.usable;
    return (i.addresses || []).filter(function (a) { return a.kind !== 'carrier'; });
  }

  /* Every device this phone has moved a file with, newest first. The log is the only source: a
   * device that has never connected is not on the ring, because this app has no way to see one. */
  function devices() {
    var by = {}, list = [], t = transfers();
    for (var i = 0; i < t.length; i++) {
      var row = t[i];
      var peer = String((row.kind === 'in' ? row.from : row.to) || '');
      if (!peer || peer === '127.0.0.1' || peer === '::1') continue;
      var d = by[peer];
      if (!d) { d = by[peer] = { address: peer, last: 0, in: 0, out: 0 }; }
      if (row.at > d.last) d.last = row.at;
      if (row.kind === 'in') d.in++; else d.out++;
    }
    for (var k in by) if (by.hasOwnProperty(k)) list.push(by[k]);
    list.sort(function (a, b) { return b.last - a.last; });
    return list;
  }

  /* Where a blip sits. Two rings, and the angle steps by the golden angle so four devices never
   * line up in a row the way evenly spaced ones do. It is deterministic: the same device keeps the
   * same place across redraws, which matters because the screen redraws every three seconds. */
  function blipPos(i) {
    var angle = (-62 + i * 137.5) * Math.PI / 180;
    var radius = (i % 2 === 0) ? 0.66 : 0.84;
    return {
      left: (50 + Math.cos(angle) * radius * 50).toFixed(2) + '%',
      top: (50 + Math.sin(angle) * radius * 50).toFixed(2) + '%'
    };
  }

  /* ---------------------------------------------------------------- search */
  function renderSearch(host) {
    var wrap = el('div', 'ph ph-search');
    var url = addr();

    var top = el('div', 'ph-top');
    var serve = el('span', 'ph-serve');
    serve.appendChild(el('i', 'ph-dot'));
    serve.appendChild(document.createTextNode(T('idle')));
    top.appendChild(serve);
    wrap.appendChild(top);

    var radar = el('div', 'ph-radar');
    // A dial that points at an angle has to point at something. The radar's sweep turned forever
    // and measured nothing - no scale, no value, no label - and on his phone on 2026-12-14 he said
    // so: a wedge at an arbitrary angle is decoration pretending to be information. So the ring is
    // a ring. The address sits in the middle of it and the devices that have moved something sit on
    // it; on a phone no other device has opened it is an empty circle, which is the truth.
    // The ring is a circle the page draws itself, not a dial: it holds the address and it is where a
    // device that has moved something puts itself. It was an SVG ring first, and it rendered at a
    // fifth of its container on his phone - a hairline circle around the address with the rest of the
    // dial empty. A circle that has to be exactly as big as its box is one line of CSS, and it cannot
    // be sized wrong.
    radar.appendChild(el('div', 'ph-ring'));
    // The address in the middle of the ring is the address a person types on the other phone, so it
    // has to be one that works from the other phone. A carrier address never is - see the engine's
    // kindOf - and on 2026-12-14 his screen offered 10.180.62.110, which nothing else can reach.
    // When there is no reachable address the slot says so and offers the one control that fixes it,
    // because an empty labelled slot is honest and a working-looking address that fails is not.
    var main = reachable()[0] || null;
    if (main) {
      var here = el('button', 'ph-here');
      here.type = 'button';
      here.appendChild(el('span', 'ph-here-t', T('thisDevice')));
      var hostPort = String(hostOf(main.url) || '\u2014');
      var cut = hostPort.lastIndexOf(':');
      // The host and the port are one string and are isolated as one: with dir on each half, an
      // RTL page laid the two isolated runs out right to left and the port sat to the LEFT of the
      // address in Arabic - "172.20.0.175:8081" read as ":8081 172.20.0.175". The element that
      // holds both carries the direction, and its two spans inherit it.
      var addrEl = el('span', 'ph-here-a');
      addrEl.setAttribute('dir', 'ltr');
      var hostEl = el('b', null, cut > 0 ? hostPort.slice(0, cut) : hostPort);
      addrEl.appendChild(hostEl);
      if (cut > 0) {
        var portEl = el('i', null, hostPort.slice(cut));
        addrEl.appendChild(portEl);
      }
      here.appendChild(addrEl);
      here.appendChild(el('span', 'ph-here-k', T('net_' + (main.kind || 'wifi'))));
      here.addEventListener('click', function () {
        try {
          if (navigator.clipboard && main.url) navigator.clipboard.writeText(main.url);
          if (A().toast) A().toast(T('copy'));
        } catch (e) {}
      });
      radar.appendChild(here);
    } else {
      /* The ring is the biggest thing on the screen, so it is where the action belongs when there is
       * nothing else in it. On 2026-12-14 it held one sentence and the control that fixes that
       * sentence sat in its own bar underneath: two objects, one of them an empty circle, and the
       * empty circle was the one the eye landed on. The address lives in this circle when there is
       * one, so the control that gets you one lives here when there is not - one object, one action,
       * nothing empty. The whole centre is the button, so a thumb cannot miss a small target inside
       * a large circle, and the label is the app's own words for what it does: it opens the screen
       * where the hotspot is switched on, because an app cannot switch it on itself. */
      var need = el('button', 'ph-need ph-need-act');
      need.type = 'button';
      need.setAttribute('data-row', 'hotspot');
      need.appendChild(el('span', 'ph-here-t', T('thisDevice')));
      need.appendChild(el('span', 'ph-need-t', T('needHotspot')));
      need.appendChild(el('span', 'ph-need-go', T('openHotspot')));
      need.addEventListener('click', function () { openHotspot(); });
      radar.appendChild(need);
    }

    // What the gate asserts: the state, and the exact words on screen.
    var st = A().state;
    if (st) {
      st.addrState = main ? 'ok' : 'none';
      st.addrWords = main
        ? hostOf(main.url) + ' | ' + T('net_' + (main.kind || 'wifi'))
        : T('needHotspot') + ' | ' + T('openHotspot') + ' | ' + T('devicesEmptyNoAddr');
    }

    var devs = devices();
    for (var i = 0; i < devs.length && i < 6; i++) {
      var p = blipPos(i);
      var b = el('div', 'ph-blip');
      b.style.left = p.left; b.style.top = p.top;
      b.appendChild(el('i', 'ph-blip-dot'));
      var lab = el('span', 'ph-blip-l');
      var lb = el('b', null, devs[i].address);
      lb.setAttribute('dir', 'ltr');
      lab.appendChild(lb);
      var le = el('em', null, (devs[i].last ? ago(devs[i].last) : '') +
        (devs[i].in ? ' · ' + devs[i].in + '↓' : '') + (devs[i].out ? ' · ' + devs[i].out + '↑' : ''));
      le.setAttribute('dir', 'ltr');
      lab.appendChild(le);
      b.appendChild(lab);
      radar.appendChild(b);
    }
    wrap.appendChild(radar);

    wrap.appendChild(el('div', 'ph-hint', T('addrHint')));

    // More than one reachable address is a real thing (a hotspot and a Wi-Fi LAN at once), and two
    // unlabelled addresses would leave him guessing. The best one is the one on the ring; the rest
    // are one tap away and each says which network it is.
    var rest = reachable().slice(1);
    if (rest.length) {
      var more = el('button', 'ph-more', T('otherAddresses', { n: rest.length }));
      more.type = 'button';
      more.setAttribute('data-row', 'moreaddr');
      var box = el('div', 'ph-addrs');
      box.hidden = true;
      rest.forEach(function (a) {
        var row = el('div', 'ph-addr-row');
        var b = el('b', null, hostOf(a.url));
        b.setAttribute('dir', 'ltr');
        row.appendChild(b);
        row.appendChild(el('em', null, T('net_' + (a.kind || 'wifi'))));
        box.appendChild(row);
      });
      more.addEventListener('click', function () { box.hidden = !box.hidden; });
      wrap.appendChild(more);
      wrap.appendChild(box);
    }
    // No reachable address at all: the control that changes that is inside the ring above, where the
    // address will be. It used to sit here as a bar of its own, which made the ring an empty circle
    // with an orphaned button under it.

    var list = el('div', 'ph-list');
    var lh = el('div', 'ph-lh');
    lh.appendChild(el('span', null, T('devices')));
    lh.appendChild(el('em', null, String(devs.length)));
    list.appendChild(lh);
    if (!devs.length) {
      // The sentence has to follow the address above it. Telling him to open an address the screen
      // is not showing is the same lie as a carrier address in the big slot: a screen that
      // contradicts itself two lines apart is worse than either line being wrong on its own.
      list.appendChild(el('div', 'ph-empty', T(main ? 'devicesEmpty' : 'devicesEmptyNoAddr')));
    } else {
      for (var j = 0; j < devs.length && j < 4; j++) {
        var r = el('div', 'ph-dev');
        r.appendChild(el('i', 'ph-dev-dot'));
        var m = el('div', 'ph-dev-m');
        var mb = el('b', null, devs[j].address);
        mb.setAttribute('dir', 'ltr');
        m.appendChild(mb);
        var me = el('em', null, (devs[j].in ? devs[j].in + ' in' : '') +
          (devs[j].in && devs[j].out ? ' · ' : '') + (devs[j].out ? devs[j].out + ' out' : ''));
        me.setAttribute('dir', 'ltr');
        m.appendChild(me);
        r.appendChild(m);
        var rt = el('span', 'ph-dev-t', devs[j].last ? ago(devs[j].last) : '');
        rt.setAttribute('dir', 'ltr');
        r.appendChild(rt);
        list.appendChild(r);
      }
    }
    wrap.appendChild(list);

    // what this phone is offering right now: the other device takes these from the same page, so
    // they belong on the screen that says "open this address"
    var offer = (info().share || []);
    if (offer.length) {
      var oc = el('div', 'ph-list ph-offer');
      var oh = el('div', 'ph-lh');
      oh.appendChild(el('span', null, T('fromDevice')));
      oh.appendChild(el('em', null, String(offer.length)));
      oc.appendChild(oh);
      for (var k = 0; k < offer.length && k < 3; k++) {
        var orow = el('div', 'ph-dev');
        orow.appendChild(el('i', 'ph-dev-dot is-file'));
        var om = el('div', 'ph-dev-m');
        om.appendChild(el('b', null, offer[k].name));
        var oe = el('em', null, bytes(offer[k].size));
        oe.setAttribute('dir', 'ltr');
        om.appendChild(oe);
        orow.appendChild(om);
        oc.appendChild(orow);
      }
      wrap.appendChild(oc);
    }

    // The space between the devices and the buttons is the app's gesture, not background: one
    // large area a computer can drop a file onto, and the way in on a phone. It replaces the
    // "Choose files" button rather than sitting above it - two controls that do one thing is the
    // duplicate this app has been told about before. The words are the app's own drop words.
    // What it says is what the device can do. A phone has no drag, so a phone is offered the words
    // for the way in it has; a computer, where a file can be dropped on the window, is offered the
    // drop. The pointer is the honest test - a native shell and a desktop browser both answer it -
    // and it is what this render can be asked to be either way.
    var canDrag = true;
    try {
      canDrag = !!(root.matchMedia && root.matchMedia('(hover: hover) and (pointer: fine)').matches);
      // headless Chrome reports no pointer at all, so the two branches could not both be
      // photographed from one build; the address says which one to draw, the same way ?mode= and
      // ?lang= already do. Nothing a person installs ever carries these.
      var q2 = String(location.search || '');
      if (/[?&]drag=1/.test(q2)) canDrag = true;
      if (/[?&]drag=0/.test(q2)) canDrag = false;
    } catch (e) {}
    // What fills it is what the device can actually do with it. A computer can drop a file on the
    // window, so it gets the drop surface. A phone has no drag: the one thing that belongs in that
    // space on a phone is the other way to connect, the code the other device scans - and it is the
    // app's own code, drawn by the app's own encoder, not a picture of one.
    if (canDrag || !main) {
      var dropArea = el('button', 'ph-drop');
      dropArea.type = 'button';
      dropArea.setAttribute('aria-label', T('chooseFiles'));
      dropArea.appendChild(el('div', 'ph-drop-t', T(canDrag ? 'dropTitle' : 'chooseFiles')));
      if (canDrag) dropArea.appendChild(el('div', 'ph-drop-s', T('dropSub')));
      dropArea.addEventListener('click', function () { press('btnFiles'); });
      ['dragenter', 'dragover'].forEach(function (ev) {
        dropArea.addEventListener(ev, function (e) { e.preventDefault(); dropArea.className = 'ph-drop is-over'; });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        dropArea.addEventListener(ev, function () { dropArea.className = 'ph-drop'; });
      });
      wrap.appendChild(dropArea);
    } else {
      var pair = el('div', 'ph-pair');
      pair.appendChild(el('div', 'ph-pair-t', T('scanCode')));
      var frame = el('div', 'ph-qr-frame');
      try { if (A().drawQR) A().drawQR(frame, main.url, 200); } catch (e) {}
      pair.appendChild(frame);
      wrap.appendChild(pair);
    }

    var acts = el('div', 'ph-acts');
    // The way in from this device. It is on the row on both platforms: a phone shows the pairing
    // code in the space above and still has to be able to send its own files.
    var send = el('button', 'ph-btn ph-btn-primary', T('chooseFiles'));
    send.type = 'button';
    send.setAttribute('data-row', 'files');
    send.addEventListener('click', function () {
      try { if (window.FerryNative && window.FerryNative.note) window.FerryNative.note("control pressed: files"); } catch (e) {}
      press('btnFiles');
    });
    acts.appendChild(send);
    // The folder picker is a real capability of this app and this screen is the one a person lands
    // on. It carried only files and the code, so on 2026-12-13 the gate could not press "folder"
    // anywhere: the control still existed in index.html, inside the Send tab this screen replaces,
    // and nothing on the screen in front of a person could reach it. homes.js:94-96 does it for the
    // other look; this is the same button, pressed the same way, named in the page's own control
    // report so the gate presses what a person sees.
    var folder = el('button', 'ph-btn ph-btn-ghost', T('chooseFolder'));
    folder.type = 'button';
    folder.setAttribute('data-row', 'folder');
    folder.addEventListener('click', function () {
      try { if (window.FerryNative && window.FerryNative.note) window.FerryNative.note("control pressed: folder"); } catch (e) {}
      press('btnFolder');
    });
    acts.appendChild(folder);
    // The code button is on every screen: the inline code above is drawn only on a window tall
    // enough to hold it, and a phone - where it is not drawn - still has to be able to show its code
    // full-screen. Taking it away there left a phone with no way to show a code at all.
    var qr = el('button', 'ph-btn ph-btn-ghost', T('showMine'));
    qr.type = 'button';
    // Named in the page's control report like its neighbours, so the gate can press the control a
    // person sees and check that it does what its label says. A button the report cannot name is a
    // button nothing checks.
    qr.setAttribute('data-row', 'qr');
    qr.addEventListener('click', function () { press('btnQr'); });
    acts.appendChild(qr);
    wrap.appendChild(acts);

    host.appendChild(wrap);
  }

  /* ---------------------------------------------------------------- transfer
   * The transfer phase. One design today; a picked design is another function in VIEWS and
   * nothing outside this file changes. */
  function renderCard(host) {
    var it = live();
    var pct = pctOf(it);
    var wrap = el('div', 'ph ph-transfer');

    var top = el('div', 'ph-top');
    var mv = el('span', 'ph-serve is-moving');
    mv.appendChild(el('i', 'ph-dot'));
    mv.appendChild(document.createTextNode(it && it.status === 'sending' ? T('moving') : T('idle')));
    top.appendChild(mv);
    wrap.appendChild(top);

    var mid = el('div', 'ph-mid');
    var stage = el('div', 'ph-stage');
    var dial = (root.FerryDial && root.FerryDial.ring)
      ? root.FerryDial.ring({ size: 300, stroke: 14, pct: pct, ticks: true })
      : null;
    if (dial) stage.appendChild(dial);
    var core = el('div', 'ph-core');
    core.appendChild(el('div', 'ph-pct', Math.round(pct) + '%'));
    core.appendChild(el('div', 'ph-file', it ? it.name : T('nothingMoving')));
    if (it) {
      var sub = el('div', 'ph-sub', bytes(it.sent) + ' / ' + bytes(it.size));
      sub.setAttribute('dir', 'ltr');
      core.appendChild(sub);
    }
    stage.appendChild(core);
    mid.appendChild(stage);

    var bits = [];
    if (it && it.rate > 0) bits.push(bytes(it.rate) + '/s');
    if (it && it.rate > 0 && it.size > it.sent) bits.push(Math.max(1, Math.round((it.size - it.sent) / it.rate)) + 's');
    // "1 files" is the kind of thing a person notices; the queue card below already names the
    // waiting file when there is only one
    var w = waiting();
    if (w > 1) bits.push(w + ' ' + T('filesWord'));
    if (bits.length) {
      var meta = el('div', 'ph-meta', bits.join(' · '));
      meta.setAttribute('dir', 'ltr');
      mid.appendChild(meta);
    }
    wrap.appendChild(mid);

    var rest = queue().filter(function (x) {
      return x !== it && (x.status === 'waiting' || x.status === 'sending');
    });
    if (rest.length) {
      var q = el('div', 'ph-list ph-queue');
      var qh = el('div', 'ph-lh');
      qh.appendChild(el('span', null, T('sending')));
      qh.appendChild(el('em', null, String(rest.length)));
      q.appendChild(qh);
      for (var i2 = 0; i2 < rest.length && i2 < 3; i2++) {
        var r2 = el('div', 'ph-dev');
        r2.appendChild(el('i', 'ph-dev-dot is-file'));
        var m2 = el('div', 'ph-dev-m');
        m2.appendChild(el('b', null, rest[i2].name));
        m2.appendChild(el('em', null, bytes(rest[i2].size)));
        r2.appendChild(m2);
        q.appendChild(r2);
      }
      wrap.appendChild(q);
    }

    var acts = el('div', 'ph-acts');
    var stop = el('button', 'ph-btn ph-btn-primary', T('stopServing'));
    stop.type = 'button';
    stop.addEventListener('click', function () {
      var x = document.querySelector('#queue .row .x-btn'); if (x) x.click();
    });
    acts.appendChild(stop);
    var more = el('button', 'ph-btn ph-btn-ghost', T('chooseFiles'));
    more.type = 'button';
    more.addEventListener('click', function () { press('btnFiles'); });
    acts.appendChild(more);
    wrap.appendChild(acts);

    host.appendChild(wrap);
  }

  var RENDER = { card: renderCard };

  function phaseNow() { return live() ? 'transfer' : 'search'; }

  function paint() {
    var host = document.getElementById('dirHost');
    if (!host || !active) return;
    current = phaseNow();
    host.innerHTML = '';
    if (current === 'transfer') (RENDER[viewName] || renderCard)(host);
    else renderSearch(host);
    try { if (A().reportRects) setTimeout(A().reportRects, 60); } catch (e) {}
  }

  function setView(name) {
    if (VIEWS.indexOf(name) < 0) return;
    viewName = name;
    try { localStorage.setItem('ferry.transferView', name); } catch (e) {}
    paint();
  }

  function mount() {
    try {
      var asked = localStorage.getItem('ferry.transferView') || '';
      if (VIEWS.indexOf(asked) >= 0) viewName = asked;
    } catch (e) {}
    if (mounted) { paint(); return; }
    mounted = true;
    paint();
    setInterval(function () { if (!document.hidden) paint(); }, 3000);
  }

  function setActive(v) {
    active = !!v;
    if (active) paint();
  }

  root.FerryPhases = {
    mount: mount, paint: paint, phase: function () { return current; },
    views: VIEWS, getView: function () { return viewName; }, setView: setView, setActive: setActive
  };
})(window);
