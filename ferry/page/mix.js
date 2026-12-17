/* FERRY by DATUM - the screen he picked, in the app, in his order.
 *
 * THE FLOW, which he corrected on 16 December:
 *
 *   "المفروض المسح يكون بعد اختيار الارسال والاستلام والمفروض ميكونش موجود اختر الملفات"
 *
 *   choose   the first thing on the screen is the choice and nothing else: إرسال or استلام.
 *   send     after the choice: the app looks for the other device and the radar is what that
 *            looks like. The code and the QR are the way in when the radar finds nothing.
 *   receive  after the choice: the camera, because the other device's code is what connects here.
 *   files    only once the two devices are connected: the pickers, the queue, the transfer.
 *
 * There is no file picker at the scan step and no file row on the same screen as the choice. A
 * file can only be chosen after the two devices are connected, which is the whole point of a
 * transfer: you pick who, then you pick what.
 *
 * Nothing here is invented. Nearby devices are the pages the engine can see on this hotspot right
 * now (/api/present), the numbers come from the page's own queue, the files from /api/inbox and
 * the queue. A list that has nothing in it says so in one line rather than drawing a device that
 * is not there.
 *
 * No network address is printed anywhere on this screen: the address is used for two things only,
 * the QR that carries it and the code derived from it.
 */
(function (root) {
  'use strict';

  var MODES = ['choose', 'send', 'receive', 'files'];
  var current = 'choose';
  var connected = false;
  var active = false, mounted = false, lastSig = '';
  var refs = {};

  function A() { return root.FerryApp || {}; }
  function T(k, v) { var t = A().T; return t ? t(k, v) : k; }
  function bytes(n) { var f = A().fmtBytes; return f ? f(n) : String(n || 0); }

  /* A number and its unit are one LTR run. Composed here, at the point the string is built, so a
   * row that prints a size, a rate or a time cannot forget it. */
  var LRI = '\u2066', PDI = '\u2069';
  function iso(t) { return LRI + t + PDI; }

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
  function info() { return (A().state && A().state.info) || {}; }
  function transfers() { return (A().state && A().state.transfers) || []; }
  function queue() { return (A().state && A().state.queue) || []; }

  /* the one thing that is moving, if one is: what the circle is about */
  function live() {
    var q = queue();
    for (var i = 0; i < q.length; i++) if (q[i].status === 'sending') return q[i];
    return null;
  }
  function staged() {
    return queue().filter(function (x) { return x.status === 'waiting'; });
  }
  function pctOf(it) { return it && it.size ? Math.min(100, (it.sent / it.size) * 100) : 0; }
  /* The address this screen may draw a code for. The engine says which of its addresses another
   * device can dial: `main` is the one it chose, `usable` are the ones on a hotspot or the same
   * network. A carrier address is in the list and is not reachable from anywhere else, so taking
   * addresses[0] drew a code for 10.180.62.110 and told nobody why it would not work. */
  function addr() {
    var i = info();
    var pick = i.main || (i.usable && i.usable.length ? i.usable[0] : null);
    var url = pick ? pick.url : '';
    if (!url && i.addresses && i.addresses.length && i.addresses[0].kind !== 'carrier') url = i.addresses[0].url;
    return String(url || '').replace(/\/$/, '');
  }

  /* What the screen has to say when there is no reachable address, in the pack's own words. The
   * gate reads these back and compares them with the Arabic pack, so a sentence that lives only in
   * this file would be a sentence nothing checks. */
  function sayAddressState() {
    var st = A().state;
    if (!st) return;
    // the state the gate has to assert against: which address it forced, and whether anything is
    // moving. Three states, three shapes - and the gate must not accept a different one.
    st.moving = live() ? 1 : 0;
    if (addr()) { st.addrState = 'ok'; st.addrWords = ''; return; }
    st.addrState = 'none';
    st.addrWords = T('needHotspot') + ' ' + T('openHotspot') + ' ' + T('devicesEmptyNoAddr');
  }

  function openHotspot() {
    try {
      if (window.FerryNative && window.FerryNative.openHotspotSettings) { window.FerryNative.openHotspotSettings(); return; }
    } catch (e) {}
    if (A().toast) A().toast(T('openHotspot'));
  }

  /* The code the screen shows instead of an address.
   *
   * It is derived from the address the engine is actually serving on, so it changes when the
   * address does and two phones in one room do not show the same code. It is a display of the
   * pairing - something a person can read out and compare - and it carries no address of its own.
   */
  var ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  function codeOf(url) {
    var s = String(url || '');
    if (!s) return '';
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 0x01000193) >>> 0;
    }
    var out = '';
    var v = h;
    for (var j = 0; j < 6; j++) {
      out += ALPHABET.charAt(v % 32);
      v = Math.floor(v / 32) + (v % 32);
    }
    return out.slice(0, 3) + '-' + out.slice(3);
  }

  /* The devices this phone has really moved something with. The log records the client's own
   * name now - never its address - so the row can name a device the way a person does. */
  function devices() {
    var seen = {}, order = [];
    var rows = transfers();
    for (var i = 0; i < rows.length; i++) {
      var t = rows[i] || {};
      var label = t.client || '';
      if (!label) continue;
      if (!seen[label]) { seen[label] = { label: label, count: 0, at: 0 }; order.push(label); }
      seen[label].count++;
      if (t.at && t.at > seen[label].at) seen[label].at = t.at;
    }
    order.sort(function (a, b) { return (seen[b].at || 0) - (seen[a].at || 0); });
    return order.map(function (k) { return seen[k]; });
  }

  function agoText(ms) {
    if (!ms) return '';
    var d = Math.max(0, Date.now() - ms);
    var m = Math.floor(d / 60000);
    if (m < 1) return T('lastSeenNow');
    if (m < 60) return m + 'm';
    var h = Math.floor(m / 60);
    if (h < 24) return h + 'h';
    return Math.floor(h / 24) + 'd';
  }

  /* ---------------------------------------------------------------- shapes
   * Drawn as shapes, not borrowed pictograms: two stacked sheets, an arrow into a line, a wedge,
   * a screen, a stop square, a chevron. Nothing here is a licensed glyph.
   */
  var SHAPE = {
    files: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">' +
      '<rect x="8.2" y="3.6" width="12.2" height="14.6" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<path d="M4.6 7.6v9.1a3.4 3.4 0 0 0 3.4 3.4h8.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    receive: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">' +
      '<path d="M12 3.8v9.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
      '<path d="M8.1 9.5 12 13.4l3.9-3.9" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M4.8 17.8h14.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">' +
      '<path d="M4.2 12.3 19.7 5.1 13.5 20.1l-2.2-5.7z" fill="currentColor"/></svg>',
    screen: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<rect x="3.7" y="5.3" width="16.6" height="11" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M8.7 19.5h6.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
      '<rect x="6.6" y="6.6" width="10.8" height="10.8" rx="2.6" fill="currentColor"/></svg>',
    open: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">' +
      '<path d="M9.2 5.6 15.4 12l-6.2 6.4" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    folder: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">' +
      '<path d="M3.8 7.9h5.6l1.7 2.2h9.1v8.1a2 2 0 0 1-2 2H5.8a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>'
  };

  /* ---------------------------------------------------------------- the mode row */

  /* One step back, and the name of the step you are on. Not a navigation strip: the choice is
   * made once, at the start, and after that the screen has a way back rather than three tabs
   * competing with the job. */
  function backRow() {
    var wrap = el('div', 'mx-back');
    var b = el('button', 'mx-backbtn');
    b.type = 'button';
    b.setAttribute('data-row', 'back');
    b.setAttribute('aria-label', T('mixBack'));
    var sh = el('span', 'mx-backshape');
    sh.innerHTML = SHAPE.open;
    b.appendChild(sh);
    b.appendChild(el('span', null, T('mixBack')));
    b.addEventListener('click', function () { go('choose'); });
    wrap.appendChild(b);
    var names = { send: T('mixSend'), receive: T('mixReceive'), files: T('mixFiles') };
    wrap.appendChild(el('span', 'mx-steptitle', names[current] || ''));
    return wrap;
  }

  /* ---------------------------------------------------------------- who is here now */

  /* The devices on this hotspot with the page open. This is not the transfer log: a phone that
   * has never moved a file with this one appears here the moment it opens the address, which is
   * what "nearby" has to mean for the choice to be a choice. */
  function present() {
    var rows = (A().state && A().state.present) || [];
    var out = [];
    for (var i = 0; i < rows.length; i++) if (rows[i] && rows[i].id) out.push(rows[i]);
    return out;
  }
  function presentRows(rows) {
    var card = el('div', 'mx-glass mx-rows');
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var row = el('button', 'mx-row is-device');
      row.type = 'button';
      row.setAttribute('data-row', 'peer-' + String(r.id).replace(/[^A-Za-z0-9_-]/g, ''));
      var chip = el('span', 'mx-dev-chip');
      chip.innerHTML = SHAPE.screen;
      row.appendChild(chip);
      row.appendChild(el('span', 'mx-name', r.name || T('mixNearby')));
      row.appendChild(el('span', 'mx-sub', T('mixConnected')));
      var chev = el('span', 'mx-open');
      chev.innerHTML = SHAPE.open;
      row.appendChild(chev);
      (function () { row.addEventListener('click', function () { go('files'); }); })();
      card.appendChild(row);
    }
    return card;
  }

  /* The searching state: a ring with a sweep and the devices that have answered. It is the send
   * step's own state, not a screen beside the app. */
  function radarStrip() {
    var wrap = el('div', 'mx-glass mx-radar');
    var ring = el('div', 'mx-radar-ring');
    var sweep = el('div', 'mx-radar-sweep');
    ring.appendChild(sweep);
    var dot = el('div', 'mx-radar-dot');
    ring.appendChild(dot);
    wrap.appendChild(ring);
    wrap.appendChild(el('div', 'mx-radar-text', T('mixSearching')));
    return wrap;
  }

  /* ---------------------------------------------------------------- rows */

  function head(title, count) {
    var h = el('div', 'mx-head');
    h.appendChild(el('span', 'mx-title', title));
    if (count) h.appendChild(el('span', 'mx-count', count));
    return h;
  }

  /* a file row: name, size, and the number that belongs to its state, all in the same columns as
   * every other row in the card */
  function fileRow(name, size, stateText, stateCls, pct) {
    var row = el('div', 'mx-row');
    var nm = el('div', 'mx-name', name);
    nm.title = name;
    row.appendChild(nm);
    row.appendChild(el('div', 'mx-num mx-ltr', iso(bytes(size))));
    row.appendChild(el('div', 'mx-num' + (stateCls ? ' ' + stateCls : ''), stateText || ''));
    if (pct != null) {
      var rail = el('div', 'mx-rail');
      var fill = el('i');
      fill.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
      rail.appendChild(fill);
      row.appendChild(rail);
    }
    return row;
  }

  /* A device row is one control, not a row with a control floating at the far end of it: the whole
   * row opens that device's transfers, and the chevron sits at the end of the device's own run as
   * the shape that says so. There is nothing left to drift to the opposite edge. */
  function deviceRow(d) {
    var row = el('button', 'mx-row is-device');
    row.type = 'button';
    row.setAttribute('data-row', 'device-' + String(d.label).replace(/[^A-Za-z0-9_-]/g, ''));
    row.setAttribute('aria-label', d.label);
    var chip = el('span', 'mx-dev-chip');
    chip.innerHTML = SHAPE.screen;
    row.appendChild(chip);
    var nm = el('span', 'mx-name', d.label);
    nm.title = d.label;
    row.appendChild(nm);
    row.appendChild(el('span', 'mx-sub', T('lastSeen', { when: agoText(d.at) })));
    var chev = el('span', 'mx-open');
    chev.innerHTML = SHAPE.open;
    chev.setAttribute('aria-hidden', 'true');
    row.appendChild(chev);
    row.addEventListener('click', function () { openDevice(d); });
    return row;
  }

  /* what the control on a device row does: the transfers that device really made, in the sheet the
   * app already has, so the row is not a decoration */
  function openDevice(d) {
    var rows = transfers().filter(function (t) { return (t.client || '') === d.label; }).slice(-20).reverse();
    var title = document.getElementById('sheetTitle');
    var body = document.getElementById('sheetBody');
    if (!title || !body) return;
    title.textContent = d.label;
    body.innerHTML = '';
    var wrap = el('div', 'mx mx-sheet');
    var card = el('div', 'mx-glass mx-rows');
    if (!rows.length) card.appendChild(el('div', 'mx-empty', T('nothingYet')));
    for (var i = 0; i < rows.length; i++) {
      var t = rows[i];
      card.appendChild(fileRow(t.name || '—', t.size || 0,
        t.kind === 'in' ? T('received') : T('send'), null, null));
    }
    wrap.appendChild(card);
    body.appendChild(wrap);
    if (A().openSheet) A().openSheet();
  }

  /* ---------------------------------------------------------------- the way in */

  function wayIn() {
    var card = el('button', 'mx-glass mx-in mx-qrcard');
    card.type = 'button';
    card.setAttribute('data-row', 'qr');
    card.setAttribute('aria-label', T('showQr'));
    card.addEventListener('click', function () { press('btnQr'); });
    var a = addr();
    var qr = el('div', 'mx-qr');
    card.appendChild(qr);
    var code = codeOf(a);
    if (code) card.appendChild(el('div', 'mx-code', code));
    card.appendChild(el('div', 'mx-cap', T('scanCode')));
    // drawn after it is in the document: the encoder needs a node with a size
    setTimeout(function () {
      try { if (A().drawQR) A().drawQR(qr, a || location.href, 168); } catch (e) {}
    }, 0);
    return card;
  }

  /* Nothing another device can reach: no code is drawn, because a code for an address that cannot
   * be dialled is a code that wastes the only minute a person gives it. The screen says why, in the
   * pack's words, and carries the control that opens the phone's hotspot settings. */
  function noAddress() {
    var card = el('div', 'mx-glass mx-in');
    card.setAttribute('data-row', 'noaddr');
    var mark = el('div', 'mx-noaddr-mark');
    mark.innerHTML = SHAPE.screen;
    card.appendChild(mark);
    card.appendChild(el('div', 'mx-noaddr-text', T('needHotspot')));
    var open = el('button', 'mx-stop');
    open.type = 'button';
    open.setAttribute('data-row', 'hotspot');
    open.appendChild(el('span', null, T('openHotspot')));
    open.addEventListener('click', openHotspot);
    card.appendChild(open);
    return card;
  }

  /* ---------------------------------------------------------------- the during state */

  function liveView(it) {
    var wrap = el('div', 'mx-glass mx-live');
    var pct = pctOf(it);
    var ring = el('div', 'mx-ring');
    var holder = el('div', 'mx-ring-holder');
    holder.style.position = 'absolute';
    holder.style.top = '0';
    holder.style.left = '0';
    ring.appendChild(holder);
    var core = el('div', 'mx-ring-core');
    var pctEl = el('div', 'mx-pct', Math.round(pct) + '%');
    core.appendChild(pctEl);
    // who it is going to: the device the log knows, never an address
    var d = devices()[0];
    if (d) core.appendChild(el('div', 'mx-peer', d.label));
    ring.appendChild(core);
    wrap.appendChild(ring);

    wrap.appendChild(el('div', 'mx-livefile', it.name));
    var meta = el('div', 'mx-livemeta', metaText(it));
    wrap.appendChild(meta);

    var stop = el('button', 'mx-stop');
    stop.type = 'button';
    stop.setAttribute('data-row', 'stop');
    stop.appendChild(el('span', null, T('stopServing')));
    var sq = el('span', 'mx-shape');
    sq.innerHTML = SHAPE.stop;
    stop.appendChild(sq);
    stop.addEventListener('click', function () {
      if (it.node && it.node.x) it.node.x.click();
    });
    wrap.appendChild(stop);

    refs = { ringHolder: holder, pct: pctEl, meta: meta };
    drawRing(holder, pct);
    return wrap;
  }

  function metaText(it) {
    var bits = [iso(bytes(it.sent) + ' / ' + bytes(it.size))];
    if (it.rate > 0) bits.push(T('rate', { rate: iso(bytes(it.rate)) }));
    if (it.rate > 0 && it.size > it.sent) {
      bits.push(T('eta', { eta: iso(Math.max(1, Math.round((it.size - it.sent) / it.rate)) + 's') }));
    }
    return bits.join(' · ');
  }

  function drawRing(holder, pct) {
    if (!holder) return;
    holder.innerHTML = '';
    if (root.FerryDial && root.FerryDial.ring) {
      holder.appendChild(root.FerryDial.ring({ size: 268, stroke: 20, pct: pct, ticks: false, cap: true }));
    }
  }

  /* ---------------------------------------------------------------- the three bodies */

  /* The first screen. Two choices, their shapes, and nothing else: no mode strip, no code, no
   * device, no file. */
  function bodyChoose() {
    var frag = document.createDocumentFragment();
    var grid = el('div', 'mx-choices');
    var picks = [
      { m: 'send', label: T('mixSend'), shape: SHAPE.send },
      { m: 'receive', label: T('mixReceive'), shape: SHAPE.receive }
    ];
    for (var i = 0; i < picks.length; i++) {
      var p = picks[i];
      var b = el('button', 'mx-choice');
      b.type = 'button';
      b.setAttribute('data-row', 'choose-' + p.m);
      var disc = el('span', 'mx-disc mx-choice-disc');
      disc.innerHTML = p.shape;
      b.appendChild(disc);
      b.appendChild(el('span', 'mx-choice-label', p.label));
      (function (step) { b.addEventListener('click', function () { go(step); }); })(p.m);
      grid.appendChild(b);
    }
    frag.appendChild(grid);
    return frag;
  }

  function bodySend() {
    var it = live();
    var frag = document.createDocumentFragment();
    if (it) {
      frag.appendChild(liveView(it));
      var rest = staged();
      if (rest.length) {
        var card = el('div', 'mx-glass mx-rows');
        for (var i = 0; i < rest.length; i++) {
          card.appendChild(fileRow(rest[i].name, rest[i].size, T('waiting'), null, null));
        }
        frag.appendChild(card);
      }
      return frag;
    }
    var here = present();
    connected = here.length > 0;
    frag.appendChild(radarStrip());
    if (here.length) {
      frag.appendChild(head(T('mixNearby'), String(here.length)));
      frag.appendChild(presentRows(here));
      var pick = el('button', 'mx-act mx-act-wide');
      pick.type = 'button';
      pick.setAttribute('data-row', 'files');
      var sh = el('span', 'mx-shape'); sh.innerHTML = SHAPE.files;
      pick.appendChild(sh);
      pick.appendChild(el('span', null, T('chooseFiles')));
      pick.addEventListener('click', function () { go('files'); });
      frag.appendChild(pick);
    } else {
      frag.appendChild(el('div', 'mx-empty mx-hint', T('mixNoneNearby')));
    }
    /* the way in, for when the radar has nothing: the code the other device reads */
    frag.appendChild(addr() ? wayIn() : noAddress());
    return frag;
  }

  function bodyReceive() {
    var frag = document.createDocumentFragment();
    var here = present();
    connected = here.length > 0;
    var files = (A().state && A().state.inbox) || [];
    if (!here.length) {
      /* nothing connected yet: the camera is the step, and there is no file control on it */
      var scan = el('button', 'mx-glass mx-scan');
      scan.type = 'button';
      scan.setAttribute('data-row', 'scan');
      var mark = el('div', 'mx-scan-mark');
      mark.innerHTML = SHAPE.screen;
      scan.appendChild(mark);
      scan.appendChild(el('div', 'mx-scan-text', T('scanTitle')));
      scan.appendChild(el('div', 'mx-scan-hint', T('scanHint')));
      scan.addEventListener('click', function () { press('btnScan'); });
      frag.appendChild(scan);
      return frag;
    }
    frag.appendChild(head(T('receivedTitle'), files.length ? String(files.length) : ''));
    var card = el('div', 'mx-glass mx-rows');
    if (!files.length) card.appendChild(el('div', 'mx-empty', T('inboxEmpty')));
    for (var i = 0; i < files.length; i++) {
      card.appendChild(fileRow(files[i].name, files[i].size, '', null, null));
    }
    frag.appendChild(card);
    return frag;
  }

  function bodyFiles() {
    var frag = document.createDocumentFragment();
    var acts = el('div', 'mx-acts');
    var pick = el('button', 'mx-act');
    pick.type = 'button';
    pick.setAttribute('data-row', 'files');
    var s1 = el('span', 'mx-shape'); s1.innerHTML = SHAPE.files;
    pick.appendChild(s1);
    pick.appendChild(el('span', null, T('chooseFiles')));
    pick.addEventListener('click', function () { press('btnFiles'); });
    acts.appendChild(pick);
    var fold = el('button', 'mx-act');
    fold.type = 'button';
    fold.setAttribute('data-row', 'folder');
    var s2 = el('span', 'mx-shape'); s2.innerHTML = SHAPE.folder;
    fold.appendChild(s2);
    fold.appendChild(el('span', null, T('chooseFolder')));
    fold.addEventListener('click', function () { press('btnFolder'); });
    acts.appendChild(fold);
    frag.appendChild(acts);
    /* Android will not grant a tree on the Download folder itself: on API 30 the system picker says
     * "Can't use this folder" over it and the person is left with a screen that looks like FERRY is
     * broken on the first folder they try. The app cannot catch that - the refusal happens inside the
     * system's own picker and nothing comes back - so it says it before the picker opens, in his own
     * words, and stays said: a line under the two controls, not a toast that disappears. */
    var hint = el('div', 'mx-folder-hint', T('folderHint'));
    hint.setAttribute('data-row', 'folder-hint');
    frag.appendChild(hint);

    var q = queue().filter(function (x) { return x.status !== 'done'; });
    frag.appendChild(head(T('mixFiles'), q.length ? String(q.length) : ''));
    var card = el('div', 'mx-glass mx-rows');
    if (!q.length) card.appendChild(el('div', 'mx-empty', T('queueEmpty')));
    for (var i = 0; i < q.length; i++) {
      var it = q[i];
      card.appendChild(fileRow(it.name, it.size,
        it.status === 'sending' ? T('moving') : it.status === 'failed' ? T('failed') : T('waiting'),
        it.status === 'sending' ? 'is-accent' : null,
        it.status === 'sending' ? pctOf(it) : null));
    }
    frag.appendChild(card);
    return frag;
  }

  var BODY = { choose: bodyChoose, send: bodySend, receive: bodyReceive, files: bodyFiles };

  function render() {
    var wrap = el('div', 'mx mx-' + current);
    if (current !== 'choose') wrap.appendChild(backRow());
    var body = el('div', 'mx-body');
    body.appendChild((BODY[current] || bodySend)());
    wrap.appendChild(body);
    return wrap;
  }

  /* ---------------------------------------------------------------- paint */

  function signature() {
    var it = live();
    var st = A().state || {};
    return [current, it ? 'live' : 'idle', present().length, queue().length, transfers().length,
      (st.inbox || []).length, addr(), st.lang || '', document.documentElement.getAttribute('dir') || ''].join('|');
  }

  function paint() {
    var host = document.getElementById('dirHost');
    if (!host || !active) return;
    var sig = signature();
    if (sig === lastSig && host.firstChild) { tickLive(); return; }
    lastSig = sig;
    refs = {};
    sayAddressState();
    host.innerHTML = '';
    host.appendChild(render());
    try { var A_ = A(); if (A_.reportRects) setTimeout(A_.reportRects, 60); } catch (e) {}
  }

  /* the numbers move between rebuilds: the percentage in the circle and the line under the file
   * are updated in place, so a tick never takes the stop control out from under a thumb */
  function tickLive() {
    var it = live();
    if (!it || !refs.pct) return;
    var pct = pctOf(it);
    refs.pct.textContent = Math.round(pct) + '%';
    if (refs.meta) refs.meta.textContent = metaText(it);
    drawRing(refs.ringHolder, pct);
  }

  function go(name) {
    if (MODES.indexOf(name) < 0) name = 'choose';
    if (name === current) return;
    current = name;
    try { localStorage.setItem('ferry.mixmode', name); } catch (e) {}
    if (name === 'receive' || name === 'files') { try { var A_ = A(); if (A_.loadInbox) A_.loadInbox(); } catch (e) {} }
    lastSig = '';
    paint();
  }

  function mount() {
    var asked = '';
    try {
      /* The app opens on the choice, always: the step is not remembered between launches, because
       * a person who opens FERRY has not decided yet what this transfer is. A query parameter can
       * still name a step, which is how the gate reaches one it has no second device for. */
      var m = /[?&]mode=(choose|send|receive|files)/.exec(location.search || '');
      if (m) asked = m[1];
    } catch (e) {}
    current = MODES.indexOf(asked) >= 0 ? asked : 'choose';
    if (mounted) { lastSig = ''; paint(); return; }
    mounted = true;
    paint();
    setInterval(function () { if (!document.hidden) paint(); }, 2000);
  }

  function setActive(v) {
    active = !!v;
    if (active) { lastSig = ''; paint(); }
  }

  root.FerryMix = {
    mount: mount, paint: paint, setActive: setActive, set: go,
    get: function () { return current; }, modes: MODES, codeOf: codeOf
  };
})(window);
