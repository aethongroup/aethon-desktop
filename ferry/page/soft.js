/* FERRY by DATUM - the soft-card screen in the running app.
 *
 * His pick, in his words: direction 10, with the search circle from direction 1 inside it.
 *
 *   direction 10   the soft consumer shape - two device cards, one progress bar, file rows with a
 *                  state at the end of each, a session card at the side, three pills at the bottom
 *   direction 1    the circle that finds the device next door - concentric rings, a sweep, the
 *                  devices that are here drawn as blips on it
 *
 * The order he has stated more than once for this product is built into the state machine rather
 * than written as a note: the circle is on the screen from the first paint, and it does not start
 * looking until Send or Receive is chosen. With no mode chosen the rings are still and the caption
 * says what to press; choosing Send or Receive starts the sweep and nothing else does.
 *
 * Two rules of his that this screen keeps without being asked:
 *   - no network address is printed anywhere. The code beside the QR is derived from the address
 *     and carries none of it; the QR carries the address, which is what a QR is for.
 *   - there is no "choose files" button on the send surface. Files are chosen in the files mode,
 *     which is where choosing files belongs.
 *
 * Every number here comes from the engine: /api/info, /api/transfers, /api/present, /api/inbox and
 * the page's own queue. Nothing is invented, and a block with nothing to show says so in one line.
 */
(function (root) {
  'use strict';

  /* His direction, in his order: the three round buttons across the top read files, receive, send.
   * They were in the reverse order, so in English the row opened with Send and in Arabic it opened
   * with the send pill on the right - the opposite of the row he picked. The array is the order on
   * screen; the reading direction decides which end it starts from, not the array. */
  var MODES = ['files', 'receive', 'send'];
  // '' is the dashboard: the screen as it opens, with the circle still
  var current = '';
  var active = false, mounted = false, lastSig = '';
  var refs = {};

  /* the few labels this screen adds that the packs do not carry yet: English and Arabic here,
   * every other language falls back to English rather than printing a key */
  var WORDS = {
    en: {
      thisPhone: 'This phone',
      session: 'Session',
      files: 'Files',
      carried: 'Carried',
      speed: 'Speed',
      internet: 'Internet',
      notUsed: 'not used',
      viaHotspot: 'via hotspot',
      noInternet: 'no internet',
      pickToScan: 'Choose Send or Receive to start looking.'
    },
    ar: {
      thisPhone: 'هذا الهاتف',
      session: 'الجلسة',
      files: 'الملفات',
      carried: 'المنقول',
      speed: 'السرعة',
      internet: 'الإنترنت',
      notUsed: 'غير مستخدم',
      viaHotspot: 'عبر الهوتسبوت',
      noInternet: 'بلا إنترنت',
      pickToScan: 'اختر إرسال أو استقبال للبدء في البحث.'
    }
  };

  function A() { return root.FerryApp || {}; }
  function T(k, v) { var t = A().T; return t ? t(k, v) : k; }
  function W(k) {
    var st = A().state || {};
    var code = String(st.lang || document.documentElement.lang || 'en').split('-')[0];
    var pack = WORDS[code] || WORDS.en;
    return pack[k] != null ? pack[k] : WORDS.en[k];
  }
  function bytes(n) { var f = A().fmtBytes; return f ? f(n) : String(n || 0); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function press(id) { var n = document.getElementById(id); if (n) n.click(); }

  var LRI = '\u2066', PDI = '\u2069';
  function iso(t) { return LRI + t + PDI; }

  function info() { return (A().state && A().state.info) || {}; }
  function transfers() { return (A().state && A().state.transfers) || []; }
  function queue() { return (A().state && A().state.queue) || []; }
  function inbox() { return (A().state && A().state.inbox) || []; }
  function live() {
    var q = queue();
    for (var i = 0; i < q.length; i++) if (q[i].status === 'sending') return q[i];
    return null;
  }
  function staged() { return queue().filter(function (x) { return x.status === 'waiting'; }); }
  function pctOf(it) { return it && it.size ? Math.min(100, (it.sent / it.size) * 100) : 0; }

  function addr() {
    var i = info();
    var pick = i.main || (i.usable && i.usable.length ? i.usable[0] : null);
    var url = pick ? pick.url : '';
    if (!url && i.addresses && i.addresses.length && i.addresses[0].kind !== 'carrier') url = i.addresses[0].url;
    return String(url || '').replace(/\/$/, '');
  }

  var ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  function codeOf(url) {
    var s = String(url || '');
    if (!s) return '';
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    var out = '', v = h;
    for (var j = 0; j < 6; j++) { out += ALPHABET.charAt(v % 32); v = Math.floor(v / 32) + (v % 32); }
    return out.slice(0, 3) + '-' + out.slice(3);
  }

  /* who is on this hotspot now, from the engine, and nothing else */
  /* the name this device gives itself, read the way the engine reads it for the nearby list, so
   * the card on the left and the blip on the circle agree about what this phone is called */
  function selfName() {
    var ua = (navigator && navigator.userAgent) || '';
    var os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone'
      : /Windows/i.test(ua) ? 'Windows' : /Mac OS X/i.test(ua) ? 'Mac'
      : /Linux/i.test(ua) ? 'Linux' : '';
    var br = /Edg\//i.test(ua) ? 'Edge' : /OPR\//i.test(ua) ? 'Opera' : /Firefox\//i.test(ua) ? 'Firefox'
      : /Chrome\//i.test(ua) ? 'Chrome' : /Safari\//i.test(ua) ? 'Safari' : '';
    if (os && br) return os + ' · ' + br;
    return os || br || (info().device || 'FERRY');
  }

  function devices() {
    var here = (window.__ferryPresent || []);
    return here.map(function (d) { return { label: d.name || 'FERRY', at: d.at || Date.now() }; });
  }

  function agoText(ms) {
    if (!ms) return '';
    var m = Math.floor(Math.max(0, Date.now() - ms) / 60000);
    if (m < 1) return T('lastSeenNow');
    if (m < 60) return m + 'm';
    var h = Math.floor(m / 60);
    if (h < 24) return h + 'h';
    return Math.floor(h / 24) + 'd';
  }

  /* the session window this screen counts over: the last day of the transfer log. The log is the
   * only record of what actually moved, and a phone-to-phone session is a day's worth at most. */
  var DAY = 86400000;
  function sessionRows() {
    var rows = transfers().filter(function (t) { return t && t.at && (Date.now() - t.at) < DAY; });
    var sum = 0;
    for (var i = 0; i < rows.length; i++) sum += Number(rows[i].size) || 0;
    return { count: rows.length, size: sum };
  }

  var SHAPE = {
    phone: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
      '<rect x="7.4" y="2.9" width="9.2" height="18.2" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M10.6 18.7h2.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    screen: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
      '<rect x="2.9" y="4.9" width="18.2" height="11.4" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M8.6 19.6h6.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
      '<path d="M4.2 12.3 19.7 5.1 13.5 20.1l-2.2-5.7z" fill="currentColor"/></svg>',
    receive: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
      '<path d="M12 3.8v9.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
      '<path d="M8.1 9.5 12 13.4l3.9-3.9" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M4.8 17.8h14.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>',
    files: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
      '<rect x="8.2" y="3.6" width="12.2" height="14.6" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<path d="M4.6 7.6v9.1a3.4 3.4 0 0 0 3.4 3.4h8.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    doc: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">' +
      '<path d="M7 3.6h6.4l3.6 3.6v13.2H7z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
      '<path d="M13.2 3.8v3.8h3.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>'
  };

  /* ---------------------------------------------------------------- the top line */

  function topLine() {
    var bar = el('div', 'sf-top');
    var net = el('div', 'sf-net');
    var a = el('i');
    var dot = el('span', 'sf-dot');
    a.appendChild(dot);
    a.appendChild(el('b', null, W('noInternet')));
    net.appendChild(a);
    net.appendChild(el('i', null, W('viaHotspot')));
    bar.appendChild(net);
    return bar;
  }

  /* ---------------------------------------------------------------- the pair */

  function pairCard() {
    var card = el('div', 'sf-card sf-pair');
    var devs = devices();
    var peer = devs[0] || null;

    var here = el('div', 'sf-dev is-here');
    var chip = el('div', 'sf-chip'); chip.innerHTML = SHAPE.phone;
    here.appendChild(chip);
    here.appendChild(el('div', 'sf-dev-name', W('thisPhone')));
    here.appendChild(el('div', 'sf-dev-sub', selfName()));
    card.appendChild(here);

    card.appendChild(el('div', 'sf-join', '—'));

    var there = el('div', 'sf-dev' + (peer ? '' : ' is-quiet'));
    var chip2 = el('div', 'sf-chip'); chip2.innerHTML = SHAPE.screen;
    there.appendChild(chip2);
    there.appendChild(el('div', 'sf-dev-name', peer ? peer.label : T('notPaired')));
    there.appendChild(el('div', 'sf-dev-sub', peer ? T('mixConnected') : T('mixSearching')));
    card.appendChild(there);
    return card;
  }

  /* ---------------------------------------------------------------- the progress */

  function progressCard() {
    var it = live();
    var q = queue().filter(function (x) { return x.status !== 'done'; });
    if (!q.length) { refs.bar = null; refs.pct = null; return null; }
    var card = el('div', 'sf-card sf-prog');
    var bar = el('div', 'sf-bar');
    var fill = el('i');
    var pct = it ? pctOf(it) : 0;
    fill.style.width = pct.toFixed(1) + '%';
    bar.appendChild(fill);
    card.appendChild(bar);

    var row = el('div', 'sf-prog-row');
    var n = q.length;
    row.appendChild(el('span', null, n === 1 ? T('oneFile') : T('filesN', { n: iso(String(n)) })));
    var right = el('span', 'sf-right sf-ltr');
    if (it) {
      var bits = [];
      if (it.rate > 0) bits.push(T('rate', { rate: iso(bytes(it.rate)) }));
      if (it.rate > 0 && it.size > it.sent) bits.push(T('eta', { eta: iso(Math.max(1, Math.round((it.size - it.sent) / it.rate)) + 's') }));
      if (!bits.length) bits.push(iso(bytes(it.sent) + ' / ' + bytes(it.size)));
      right.textContent = bits.join(' · ');
    } else {
      right.textContent = iso(bytes(staged().reduce(function (s, x) { return s + (Number(x.size) || 0); }, 0)));
    }
    row.appendChild(right);
    card.appendChild(row);
    refs.bar = fill; refs.pct = right;
    return card;
  }

  /* ---------------------------------------------------------------- the circle */

  function sonarCard() {
    var scanning = current === 'send' || current === 'receive';
    var card = el('div', 'sf-card sf-sonar' + (scanning ? ' is-scanning' : ''));
    card.setAttribute('data-row', 'sonar');
    var scope = el('div', 'sf-scope');
    scope.appendChild(el('div', 'sf-ring r1'));
    scope.appendChild(el('div', 'sf-ring r2'));
    scope.appendChild(el('div', 'sf-ring r3'));
    scope.appendChild(el('div', 'sf-sweep'));

    var core = el('div', 'sf-core');
    var chip = el('div', 'sf-chip'); chip.innerHTML = SHAPE.phone;
    core.appendChild(chip);
    core.appendChild(el('span', null, W('thisPhone')));
    scope.appendChild(core);

    var devs = devices();
    var spots = [[214, 40], [332, 38], [86, 44], [150, 46]];
    for (var i = 0; i < devs.length && i < spots.length; i++) {
      var deg = spots[i][0] * Math.PI / 180, r = spots[i][1];
      var b = el('div', 'sf-blip' + (scanning ? '' : ' is-idle'));
      b.style.left = (50 + Math.cos(deg) * r).toFixed(2) + '%';
      b.style.top = (50 + Math.sin(deg) * r).toFixed(2) + '%';
      b.appendChild(el('b'));
      b.appendChild(el('span', null, devs[i].label));
      scope.appendChild(b);
    }
    card.appendChild(scope);

    var side = el('div', 'sf-sonar-side');
    side.appendChild(el('div', 'sf-title', T('mixNearby')));
    var cap = !addr()
      ? T('devicesEmptyNoAddr')
      : (scanning
        ? (devs.length ? T('mixConnected') : T('mixSearching'))
        : (devs.length ? W('pickToScan') : T('mixNoneNearby')));
    side.appendChild(el('div', 'sf-cap', cap));
    if (devs.length) {
      var tags = el('div', 'sf-tags');
      for (var j = 0; j < devs.length; j++) {
        tags.appendChild(el('span', 'sf-tag', devs[j].label + (devs[j].at ? ' · ' + agoText(devs[j].at) : '')));
      }
      side.appendChild(tags);
    }
    card.appendChild(side);
    return card;
  }

  /* ---------------------------------------------------------------- the rows */

  function fileRow(name, size, stateText, stateCls, pct) {
    var row = el('div', 'sf-row');
    var file = el('div', 'sf-file');
    var ic = el('i'); ic.innerHTML = SHAPE.doc;
    file.appendChild(ic);
    var nm = el('b', null, name || '—');
    nm.title = name || '';
    file.appendChild(nm);
    row.appendChild(file);
    row.appendChild(el('div', 'sf-size sf-ltr', iso(bytes(size))));
    row.appendChild(el('div', 'sf-state' + (stateCls ? ' ' + stateCls : ''), stateText || ''));
    return row;
  }

  function filesCard() {
    var card = el('div', 'sf-card');
    var head = el('div', 'sf-head');
    head.appendChild(el('div', 'sf-title', T('mixRecent')));
    var q = queue(), moved = transfers().slice(-4).reverse();
    head.appendChild(el('div', 'sf-count', String(q.length + moved.length)));
    card.appendChild(head);

    var rows = el('div', 'sf-rows');
    var it = live();
    if (it) rows.appendChild(fileRow(it.name, it.size, Math.round(pctOf(it)) + '%', 'is-live'));
    var st = staged();
    for (var i = 0; i < st.length; i++) rows.appendChild(fileRow(st[i].name, st[i].size, T('waiting'), null));
    for (var j = 0; j < moved.length; j++) {
      var t = moved[j] || {};
      var word = (t.kind === 'in') ? T('received') : T('doneWord');
      var when = t.at ? agoText(t.at) : '';
      rows.appendChild(fileRow(t.name || '—', t.size || 0, word + (when ? ' · ' + when : ''), 'is-ok'));
    }
    if (!rows.children.length) rows.appendChild(el('div', 'sf-empty', T('nothingYet')));
    card.appendChild(rows);
    return card;
  }

  /* ---------------------------------------------------------------- the session card */

  function sessionCard() {
    var card = el('div', 'sf-card');
    var head = el('div', 'sf-head');
    head.appendChild(el('div', 'sf-title', W('session')));
    card.appendChild(head);
    var kv = el('div', 'sf-kv');
    var s = sessionRows();
    var it = live();

    function row(label, value) {
      var r = el('div', 'sf-kv-row');
      r.appendChild(el('span', null, label));
      var b = el('b', 'sf-ltr', value);
      r.appendChild(b);
      return r;
    }
    kv.appendChild(row(W('files'), iso(String(s.count))));
    kv.appendChild(row(W('carried'), iso(bytes(s.size))));
    kv.appendChild(row(W('speed'), it && it.rate > 0 ? iso(bytes(it.rate) + '/s') : '—'));
    kv.appendChild(row(W('internet'), W('notUsed')));
    card.appendChild(kv);
    return card;
  }

  /* ---------------------------------------------------------------- the mode steps */

  function wayIn() {
    var card = el('button', 'sf-in');
    card.type = 'button';
    card.setAttribute('data-row', 'qr');
    card.setAttribute('aria-label', T('showQr'));
    card.addEventListener('click', function () { press('btnQr'); });
    var qr = el('div', 'sf-qr');
    card.appendChild(qr);
    var text = el('div', 'sf-in-text');
    var code = codeOf(addr());
    if (code) text.appendChild(el('div', 'sf-code', code));
    text.appendChild(el('div', 'sf-in-sub', T('scanCode')));
    card.appendChild(text);
    setTimeout(function () {
      try { if (A().drawQR) A().drawQR(qr, addr() || location.href, 96); } catch (e) {}
    }, 0);
    return card;
  }

  function noAddress() {
    var card = el('div', 'sf-card');
    card.setAttribute('data-row', 'noaddr');
    card.appendChild(el('div', 'sf-empty', T('needHotspot')));
    var open = el('button', 'sf-act');
    open.type = 'button';
    open.setAttribute('data-row', 'hotspot');
    open.appendChild(el('span', null, T('openHotspot')));
    open.addEventListener('click', function () {
      try {
        if (window.FerryNative && window.FerryNative.openHotspotSettings) { window.FerryNative.openHotspotSettings(); return; }
      } catch (e) {}
      if (A().toast) A().toast(T('openHotspot'));
    });
    card.appendChild(open);
    return card;
  }

  function inboxCard() {
    var card = el('div', 'sf-card');
    var head = el('div', 'sf-head');
    head.appendChild(el('div', 'sf-title', T('receivedTitle')));
    var files = inbox();
    head.appendChild(el('div', 'sf-count', String(files.length)));
    card.appendChild(head);
    var rows = el('div', 'sf-rows');
    if (!files.length) rows.appendChild(el('div', 'sf-empty', T('inboxEmpty')));
    for (var i = 0; i < files.length; i++) rows.appendChild(fileRow(files[i].name, files[i].size, T('received'), 'is-ok'));
    card.appendChild(rows);
    return card;
  }

  function pickers() {
    var card = el('div', 'sf-card');
    var acts = el('div', 'sf-acts');
    var pick = el('button', 'sf-act');
    pick.type = 'button';
    pick.setAttribute('data-row', 'files');
    var s1 = el('span'); s1.innerHTML = SHAPE.files;
    pick.appendChild(s1);
    pick.appendChild(el('span', null, T('chooseFiles')));
    pick.addEventListener('click', function () { press('btnFiles'); });
    acts.appendChild(pick);
    var fold = el('button', 'sf-act');
    fold.type = 'button';
    fold.setAttribute('data-row', 'folder');
    var s2 = el('span'); s2.innerHTML = SHAPE.files;
    fold.appendChild(s2);
    fold.appendChild(el('span', null, T('chooseFolder')));
    fold.addEventListener('click', function () { press('btnFolder'); });
    acts.appendChild(fold);
    card.appendChild(acts);
    var hint = el('div', 'sf-empty', T('folderHint'));
    hint.setAttribute('data-row', 'folder-hint');
    card.appendChild(hint);
    return card;
  }

  /* ---------------------------------------------------------------- the pills */

  function pills() {
    var wrap = el('div', 'sf-pills');
    var names = { send: T('mixSend'), receive: T('mixReceive'), files: T('mixFiles') };
    for (var i = 0; i < MODES.length; i++) {
      var m = MODES[i];
      var b = el('button', 'sf-pill' + (m === current ? ' is-on' : ''));
      b.type = 'button';
      /* The fleet's name for a mode button, the same one the mix screen uses and the same one the
       * device gate presses by: mode-<mode>. It was pill-<mode> on this screen alone, so the gate
       * counted zero mode controls on the screen the app actually ships and could not press Send. */
      b.setAttribute('data-row', 'mode-' + m);
      b.setAttribute('aria-pressed', m === current ? 'true' : 'false');
      var ic = el('span'); ic.innerHTML = SHAPE[m];
      b.appendChild(ic);
      b.appendChild(el('span', null, names[m]));
      /* A mode button selects its mode. It used to toggle: pressing the mode already in front sent the
       * screen back to the landing, so a second press - the gate's "back to the send mode", or a person
       * tapping Send twice - took the code card off the screen. The device gate read qr=0 at that
       * moment and was right; a single press in a static run showed the card and was also right. The
       * press is idempotent now, which is what a mode button means. */
      (function (mode) {
        b.addEventListener('click', function () { setMode(mode); });
      })(m);
      wrap.appendChild(b);
    }
    return wrap;
  }

  /* ---------------------------------------------------------------- paint */

  /* What the screen says about the address, for the gate to assert against. The gate forces a phone
   * on mobile data with no hotspot and then reads the words on the screen: this screen never said
   * them, so with no address it offered nothing to press and the device list talked about an address
   * that was not there. Same three strings mix.js and phases.js use, so all three screens answer the
   * same question the same way. */
  function sayAddressState() {
    var st = A().state;
    if (!st) return;
    st.moving = live() ? 1 : 0;
    if (addr()) { st.addrState = 'ok'; st.addrWords = ''; return; }
    st.addrState = 'none';
    st.addrWords = T('needHotspot') + ' ' + T('openHotspot') + ' ' + T('devicesEmptyNoAddr');
  }

  function render() {
    sayAddressState();
    var wrap = el('div', 'sf sf-' + (current || 'home'));
    wrap.appendChild(topLine());
    wrap.appendChild(pills());
    var grid = el('div', 'sf-grid');
    /* The step a person chose comes first, directly under the mode buttons. It used to be built after
     * the device cards and the search circle, so on a phone the thing they had just asked for started
     * at y=624 in a 640-tall screen: pressing Send gave a code card with 16px of it visible, and the
     * device gate read qr=0 and said - correctly - that the step a person chose had no way in on it.
     * Choosing a mode is a request for that mode's content; it belongs at the top of the flow. */
    var step = null;
    if (current === 'send') { step = (addr() ? wayIn() : noAddress()); }
    // no address at all: the landing has to carry the way to turn the hotspot on. Without this the
    // screen said there was no hotspot and offered nothing to press.
    else if (!addr()) { step = noAddress(); }
    else if (current === 'receive') { step = inboxCard(); }
    else if (current === 'files') { step = pickers(); }
    if (step) { step.classList.add('sf-a-step'); grid.appendChild(step); }
    var pair = pairCard(); pair.classList.add('sf-a-pair'); grid.appendChild(pair);
    var sonar = sonarCard(); sonar.classList.add('sf-a-sonar'); grid.appendChild(sonar);
    var prog = progressCard();
    if (prog) { prog.classList.add('sf-a-prog'); grid.appendChild(prog); }
    var rows = filesCard(); rows.classList.add('sf-a-rows'); grid.appendChild(rows);
    var sess = sessionCard(); sess.classList.add('sf-a-sess'); grid.appendChild(sess);
    wrap.appendChild(grid);
    return wrap;
  }

  function signature() {
    var it = live();
    var st = A().state || {};
    return [current, it ? 'live' : 'idle', queue().length, transfers().length,
      (st.inbox || []).length, devices().length, addr(), st.lang || '',
      document.documentElement.getAttribute('dir') || '',
      document.documentElement.getAttribute('data-theme') || ''].join('|');
  }

  function paint() {
    var host = document.getElementById('dirHost');
    if (!host || !active) return;
    var sig = signature();
    if (sig === lastSig && host.firstChild) { tick(); return; }
    lastSig = sig;
    refs = {};
    host.innerHTML = '';
    host.appendChild(render());
  }

  /* the bar and the numbers move between rebuilds; they are updated in place so a tick never
   * rebuilds the screen under a thumb */
  function tick() {
    var it = live();
    if (!it || !refs.bar) return;
    var p = pctOf(it);
    refs.bar.style.width = p.toFixed(1) + '%';
    if (refs.pct) {
      var bits = [];
      if (it.rate > 0) bits.push(T('rate', { rate: iso(bytes(it.rate)) }));
      if (it.rate > 0 && it.size > it.sent) bits.push(T('eta', { eta: iso(Math.max(1, Math.round((it.size - it.sent) / it.rate)) + 's') }));
      if (bits.length) refs.pct.textContent = bits.join(' · ');
    }
  }

  function setMode(name) {
    if (name && MODES.indexOf(name) < 0) name = '';
    if (name === current) return;
    current = name;
    try { localStorage.setItem('ferry.softmode', current); } catch (e) {}
    if (current === 'receive') { try { var a = A(); if (a.loadInbox) a.loadInbox(); } catch (e) {} }
    lastSig = '';
    paint();
  }

  function applyScheme() {
    // his pick: scheme 5, ice
    var n = '5';
    try { n = localStorage.getItem('ferry.sf') || '5'; } catch (e) {}
    document.documentElement.setAttribute('data-sf', n);
  }

  function mount() {
    applyScheme();
    var asked = '';
    try { asked = localStorage.getItem('ferry.softmode') || ''; } catch (e) {}
    if (MODES.indexOf(asked) < 0) asked = '';
    // a mode carried over from the last visit starts scanning on arrival, which is what choosing
    // it meant; the dashboard is the only state where the circle is still
    current = asked;
    if (mounted) { lastSig = ''; paint(); return; }
    mounted = true;
    paint();
    setInterval(function () { if (!document.hidden) paint(); }, 1500);
  }

  function setActive(v) {
    active = !!v;
    try {
      document.documentElement.classList.toggle('sf-on', active);
    } catch (e) {}
    if (active) { lastSig = ''; paint(); }
  }

  root.FerrySoft = {
    mount: mount, paint: paint, setActive: setActive, set: setMode,
    get: function () { return current; }, modes: MODES, codeOf: codeOf
  };
})(window);
