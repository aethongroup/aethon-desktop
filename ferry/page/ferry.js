/* FERRY by DATUM - the page.
 *
 * This file is the product on every surface: served by the Node engine on a computer, served by
 * the Java engine inside the Android app, and loaded by the desktop shell. So it is written for
 * the worst browser in the room - plain ES5, XMLHttpRequest, no fetch, no promises, no framework,
 * no build step, no external request of any kind. If the other machine is a 2012 Windows laptop on
 * a phone hotspot, this still runs.
 *
 * English strings live in EN below. Every other language is a pack in i18n/<code>.json, fetched
 * from this same origin, so the page is fully offline either way.
 */
(function () {
  'use strict';

  var CHUNK = 8 * 1024 * 1024;
  var RTL = /^(ar|he|fa|ur|ps|sd|ug|yi|ckb)$/;

  var EN = {
    thisDevice: 'This device',
    addrHint: 'Open this address on the other device. Same network, no internet needed.',
    net_hotspot: 'Hotspot',
    net_wifi: 'Same Wi-Fi',
    net_carrier: 'Mobile data',
    needHotspot: 'No hotspot yet. Turn the hotspot on and the other phone can open this address.',
    openHotspot: 'Open hotspot settings',
    otherAddresses: 'Other addresses ({n})',
    copy: 'Copy address',
    showQr: 'QR code',
    send: 'Send',
    fromDevice: 'From device',
    received: 'Received',
    dropTitle: 'Drop files here',
    dropSub: 'or choose them from this device. Folders work too.',
    chooseFiles: 'Choose files',
    chooseFolder: 'Choose folder',
    folderHint: 'Android will not hand over the Download folder itself: open it and pick a folder inside it.',
    queueEmpty: 'Nothing in the queue yet.',
    sending: 'Sending',
    devices: 'Devices',
    setDirection: 'Direction',
    dir_radar: 'Radar',
    dir_station: 'Station',
    dir_tray: 'Tray',
    screen_phases: 'Two phases',
    nothingMoving: 'Nothing moving',
    lastWas: 'Last:',
    resumeWord: 'Resume',
    scanTitle: 'Scan a code',
    showMine: 'Show my code',
    noScanner: 'This device cannot scan codes',
    scanHint: 'Point the camera at the other device’s code',
    noCamera: 'The camera was refused, so nothing can be scanned',
    notACode: 'That is not a FERRY address',
    moving: 'Moving',
    doneWord: 'Done',
    idle: 'Ready',
    filesWord: 'files',
    nothingYet: 'Nothing has moved yet.',
    stopServing: 'Stop',
    mixBack: 'Back',
    mixSearching: 'Looking for a nearby device',
    mixNearby: 'Nearby devices',
    mixNoneNearby: 'No device yet. Open the address on the other device, or let it scan the code.',
    mixConnected: 'Connected',
    scanCode: 'Scan this code',
    chooseFilesTitle: 'Choose files',
    offeredTitle: 'Offered by this device',
    selectAll: 'Select all',
    trayTitle: 'Move files without a cable',
    traySub: 'This phone is the server. The other device opens the address and takes what you offer.',
    dropHint: 'Drop files here, or use the buttons below.',
    startTransfer: 'Start transfer',
    accessTitle: 'Access',
    devicesEmpty: 'No device yet. Open this address on the other phone.',
    devicesEmptyNoAddr: 'Turn the hotspot on first. There is no address for the other phone to open yet.',
    inFlight: 'In flight',
    doneTitle: 'Done',
    doneEmpty: 'Nothing has moved yet.',
    pairedWith: 'Paired with {peer}',
    notPaired: 'No device yet',
    lastSeenNow: 'now',
    lastSeen: 'last seen {when}',
    fromPeer: 'from {peer}',
    toPeer: 'to {peer}',
    fileCount: '{n} files',
    fileCountOne: '{n} file',
    fromDeviceTitle: 'Offered by this device',
    refresh: 'Refresh',
    fromDeviceHint: 'Files chosen on the device itself. Pick one to pull it to this browser.',
    shareEmpty: 'The device is not offering any files right now.',
    receivedTitle: 'Arrived on this device',
    receivedHint: 'Files this device received from the browser.',
    inboxEmpty: 'Nothing has arrived yet.',
    privacy: 'Privacy',
    terms: 'Terms',
    copied: 'Address copied',
    copyFailed: 'Could not copy. Select the address and copy it.',
    qrTitle: 'Scan to open',
    langTitle: 'Language',
    setTitle: 'Settings',
    setLang: 'Language',
    setLook: 'Appearance',
    setVersion: 'Version',
    setNotif: 'Notifications',
    setNotifNA: 'Not available on a computer',
    setNotifOn: 'On',
    setNotifOff: 'Off',
    setNotifWhy: 'Tells you when a file lands while you are looking at something else.',
    setBackup: 'Backup',
    setBackupSave: 'Save a copy',
    setBackupRestore: 'Restore from a file',
    setBackupSaved: 'Saved to {where}',
    setBackupFailed: 'Could not write the file',
    setBackupRestored: 'Restored. Reloading.',
    setBackupBad: 'That is not a FERRY settings file.',
    setUpd: 'Update',
    setUpdChecking: 'Checking',
    setUpdNone: 'Up to date',
    setUpdNew: 'New version available',
    setUpdAsk: 'Tap to install',
    setUpdNoFeed: 'No update published yet',
    setUpdTransfer: 'Finish the transfer first',
    setUpdError: 'Could not check',
    setUpdInstalling: 'Installing',
    setUpdFailed: 'Install did not finish',
    searchLang: 'Search languages',
    waiting: 'Waiting',
    sending: 'Sending',
    done: 'Arrived',
    failed: 'Failed',
    cancelled: 'Cancelled',
    retry: 'Retry',
    cancel: 'Cancel',
    resuming: 'Continuing {name} from where it stopped',
    saved: 'Saved {name}',
    saving: 'Saving',
    handed: 'Handed to the browser - it will ask where to save',
    rate: '{rate}/s',
    eta: '{eta} left',
    remaining: '{n} left',
    seconds: '{n}s',
    minutes: '{n}m',
    hours: '{n}h',
    sha: 'SHA-256 {hash}',
    networkError: 'Connection lost. Retry to continue from where it stopped.',
    serverError: 'The device answered {code}.',
    pickOnDevice: 'Choose on this device',
    pickHint: 'Pick files on the device itself; they appear here for the browser to pull.',
    clearing: 'Clearing',
    clearShare: 'Stop offering',
    versionLabel: 'Version',
    permEntry: 'Access',
    permTitle: 'What FERRY can reach',
    permSub: 'Everything this app touches, in one place, in plain words.',
    permReachTitle: 'What it can reach',
    permReach: 'The files and folders you choose yourself, one transfer at a time, from the picker the phone shows you. It sees only what you chose. A file you offer stays in FERRY until you stop offering it.',
    permNoReachTitle: 'What it cannot reach',
    permNoReach: 'Everything else. It cannot open your photos, your Downloads, or the folders of another app, and it cannot list what is on the device. No setting in FERRY widens this: the picker is the only door, and you are the one who opens it.',
    permAskTitle: 'What it asks you for',
    permNotifName: 'Notifications',
    permNotifWhy: 'So a finished transfer or an arriving file can tell you while you are in another app. Without it FERRY still works: you see the result when you come back.',
    permNotifAskable: 'Not asked yet',
    permNotifGranted: 'Allowed',
    permNotifDenied: 'Not allowed',
    permNotifBlocked: 'Blocked in Android settings',
    permNotifNotNeeded: 'Not needed on this version of Android',
    permFilesName: 'Files on this phone',
    permFilesWhy: 'Reading a file the system hands to FERRY: one you picked, or one another app shared into it. FERRY never lists your storage and never opens anything you did not choose. Android 13 and later needs no permission for this at all, because the picker grants each file on its own.',
    permServeTitle: 'Serving right now',
    permServeWhy: 'While FERRY is open, this phone is the server: the other device opens the address above and takes what you offer. Stop it and the phone stops being a server until you open FERRY again.',
    permServeStop: 'Stop serving',
    permServeAfter: 'Transfers already running will finish. Nothing new will be accepted.',
    permAskNow: 'Ask now',
    permOpenSettings: 'Open settings',
    permNoAsk: 'Nothing to ask here. In a browser, the browser itself asks where a file should be saved.',
    permCamName: 'Camera',
    permCamWhy: 'One thing only: reading the other device\u2019s code when you press scan. The system asks at that moment.',
    permNeverTitle: 'What it never asks for',
    permNever: 'Camera, microphone, contacts, location, phone calls, text messages, calendar. None of them are in the app.',
    permUsesTitle: 'What it uses without asking',
    permUses: 'The network, because this phone is the server the other device connects to; and keeping the device awake during a transfer, so a long one survives the screen going off. Neither is a choice FERRY offers you, and neither one reaches the internet.',
    noAddress: 'No network address yet. Turn on the hotspot and try again.',
    themeSystem: 'System',
    themeDark: 'Dark',
    themeLight: 'Light',
    themeNow: 'Theme: {name}',
    upTo: 'Up to {size}',
    filesN: '{n} files',
    oneFile: '1 file',
    /* the picked screen: three modes, one current */
    mixFiles: 'Files',
    mixRecent: 'Recent transfers',
    screen_soft: 'Soft cards',
    mixReceive: 'Receive',
    mixSend: 'Send',
    screen_mix: 'The picked screen'
  };

  var state = {
    present: [],
    sheetKind: null,
    info: null,
    lang: 'en',
    S: EN,
    langs: [],
    queue: [],
    inbox: [],
    running: false,
    perm: null,
    permOpen: false,
    ready: false
  };

  /* ------------------------------------------------------------------ helpers */

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function on(node, ev, fn) {
    if (!node) return;
    if (node.addEventListener) node.addEventListener(ev, fn, false);
    else if (node.attachEvent) node.attachEvent('on' + ev, fn);
  }

  function T(key, vars) {
    var s = (state.S && state.S[key] != null) ? state.S[key] : EN[key];
    if (s == null) s = key;
    if (!vars) return s;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return vars[k] != null ? vars[k] : m;
    });
  }

  function fmtBytes(n) {
    if (n == null || isNaN(n)) return '0 B';
    if (n < 1024) return Math.round(n) + ' B';
    var units = ['KB', 'MB', 'GB', 'TB'];
    var v = n / 1024, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (v >= 100 ? Math.round(v) : v.toFixed(v >= 10 ? 0 : 1)) + ' ' + units[i];
  }

  function fmtDuration(sec) {
    if (!isFinite(sec) || sec < 0) return '';
    if (sec < 60) return T('seconds', { n: Math.ceil(sec) });
    if (sec < 3600) return T('minutes', { n: Math.round(sec / 60) });
    return T('hours', { n: (sec / 3600).toFixed(1) });
  }

  /* A toast is transient or it is a lie. Three things end one: its own timer, a screen change, and
   * the transfer it talks about finishing. Measured 2026-12-13: "Continuing big.bin from where it
   * stopped" was still on screen after every file was done, on all three directions, because
   * nothing ever took it down - a status line announcing work that was not happening.
   *
   * While it is up the screen makes room for it instead of being covered by it: the page adds a
   * class and the content is pushed down, so a toast never sits on a title or a button. */
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    if (!msg) { hideToast(); return; }
    t.textContent = msg;
    t.hidden = false;
    document.documentElement.classList.add('toast-up');
    clearTimeout(toast._t);
    toast._t = setTimeout(hideToast, 2600);
  }

  function hideToast() {
    var t = $('toast');
    clearTimeout(toast._t);
    if (t) t.hidden = true;
    document.documentElement.classList.remove('toast-up');
  }

  /* This page's own name for itself. The engine never names a device by its address, so each page
   * says who it is on every ask: an id it keeps, and a name read off the device it is running on.
   * That is what makes "nearby devices" a fact the engine can report instead of a guess. */
  var CID = (function () {
    try {
      var k = localStorage.getItem('ferry.cid');
      if (!k) { k = 'c' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); localStorage.setItem('ferry.cid', k); }
      return k;
    } catch (e) { return 'c' + Math.random().toString(36).slice(2, 12); }
  })();

  function selfName() {
    var ua = navigator.userAgent || '';
    var os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone'
      : /Windows/i.test(ua) ? 'Windows' : /Mac OS X/i.test(ua) ? 'Mac'
      : /Linux/i.test(ua) ? 'Linux' : '';
    var br = /Edg\//i.test(ua) ? 'Edge' : /OPR\//i.test(ua) ? 'Opera' : /Firefox\//i.test(ua) ? 'Firefox'
      : /Chrome\//i.test(ua) ? 'Chrome' : /Safari\//i.test(ua) ? 'Safari' : '';
    if (os && br) return os + ' · ' + br;
    return os || br || 'FERRY';
  }

  function withPresence(url) {
    if (!url || url.indexOf('/api/') !== 0) return url;
    var sep = url.indexOf('?') >= 0 ? '&' : '?';
    return url + sep + 'cid=' + encodeURIComponent(CID) + '&cname=' + encodeURIComponent(selfName());
  }

  function ajax(method, url, body, cb) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, withPresence(url), true);
    xhr.onload = function () {
      var data = null;
      try { data = JSON.parse(xhr.responseText || '{}'); } catch (e) { data = null; }
      if (xhr.status >= 200 && xhr.status < 300) cb(null, data);
      else cb({ code: xhr.status, message: (data && data.error) || ('HTTP ' + xhr.status) }, data);
    };
    xhr.onerror = function () { cb({ code: 0, message: 'network' }); };
    if (body && typeof body === 'object' && !(body instanceof Blob)) {
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify(body));
    } else {
      xhr.send(body || null);
    }
    return xhr;
  }

  function getJSON(url, cb) { ajax('GET', url, null, cb); }
  function postJSON(url, body, cb) { ajax('POST', url, body, cb); }

  function fileURL(kind, rel) {
    return '/api/' + kind + '/' + rel.split('/').map(encodeURIComponent).join('/');
  }

  /* ------------------------------------------------------------------ theme */

  function currentMode() {
    try { return localStorage.getItem('ferry.mode') || 'system'; } catch (e) { return 'system'; }
  }

  function applyMode(mode) {
    var root = document.documentElement;
    var dark = mode === 'dark' ||
      (mode === 'system' && !(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches));
    root.setAttribute('data-mode', mode);
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    try { if (window.FerryNative && window.FerryNative.setTheme) window.FerryNative.setTheme(dark ? 'dark' : 'light'); } catch (e) {}
    // keep every other class the page put on <html> - overwriting className here is how the
    // desktop shell's in-shell marker disappeared the moment the theme was applied
    var others = String(root.className || '').replace(/\btheme-(dark|light)\b/g, '').replace(/\s+/g, ' ').trim();
    root.className = (others ? others + ' ' : '') + (dark ? 'theme-dark' : 'theme-light');
    var mt = $('metaTheme');
    if (mt) mt.setAttribute('content', dark ? '#071018' : '#eaf1f3');
    try { localStorage.setItem('ferry.mode', mode); } catch (e) {}
    var btn = $('btnTheme');
    if (btn) btn.setAttribute('title', T('themeNow', {
      name: T(mode === 'dark' ? 'themeDark' : mode === 'light' ? 'themeLight' : 'themeSystem')
    }));
  }

  function cycleMode() {
    var order = ['system', 'dark', 'light'];
    var now = currentMode();
    var next = order[(order.indexOf(now) + 1) % order.length];
    applyMode(next);
    toast(T('themeNow', { name: T(next === 'dark' ? 'themeDark' : next === 'light' ? 'themeLight' : 'themeSystem') }));
  }

  /* ------------------------------------------------------------------ i18n */

  function applyStrings() {
    var nodes = document.querySelectorAll('[data-t]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-t');
      var txt = T(k);
      if (nodes[i].tagName === 'INPUT' || nodes[i].tagName === 'TEXTAREA') nodes[i].setAttribute('placeholder', txt);
      else nodes[i].textContent = txt;
    }
    var chip = $('langChip');
    if (chip) chip.textContent = state.lang.split('-')[0].toUpperCase();
    var drop = $('drop');
    if (drop) drop.setAttribute('aria-label', T('chooseFiles'));
    var pb = $('btnPerm');
    if (pb) { pb.setAttribute('aria-label', T('permEntry')); pb.setAttribute('title', T('permEntry')); }
    if (state.permOpen) renderPerm();
    var p = document.querySelector('.foot a[href^="privacy"]');
    var t = document.querySelector('.foot a[href^="terms"]');
    var ar = state.lang.split('-')[0] === 'ar';
    if (p) p.setAttribute('href', ar ? 'privacy.ar.html' : 'privacy.html');
    if (t) t.setAttribute('href', ar ? 'terms.ar.html' : 'terms.html');
    applyMode(currentMode());
  }

  function setLang(code, cb) {
    state.lang = code;
    var base = code.split('-')[0];
    var root = document.documentElement;
    root.setAttribute('lang', code);
    root.setAttribute('dir', RTL.test(base) ? 'rtl' : 'ltr');
    try { localStorage.setItem('ferry.lang', code); } catch (e) {}
    if (base === 'en') {
      state.S = EN;
      applyStrings();
      if (cb) cb();
      return;
    }
    getJSON('i18n/' + encodeURIComponent(code) + '.json', function (err, pack) {
      if (err || !pack || typeof pack !== 'object') {
        state.S = EN;
        state.lang = 'en';
        root.setAttribute('lang', 'en');
        root.setAttribute('dir', 'ltr');
      } else {
        var merged = {};
        for (var k in EN) if (EN.hasOwnProperty(k)) merged[k] = EN[k];
        for (var j in pack) if (pack.hasOwnProperty(j) && j !== '_meta') merged[j] = pack[j];
        state.S = merged;
      }
      applyStrings();
      if (cb) cb();
    });
  }

  function openLangSheet() {
    /* Which sheet is open, not just whether one is. The settings sheet is repainted whenever the
     * update state changes, and the page now polls the engine every four seconds for who is on the
     * hotspot - so a repaint landed on top of an open language sheet, replaced the 98 rows with the
     * settings rows, and the list was gone before a person could press anything. On the device gate
     * that read as "the Language row opens nothing" and the app never left English. */
    state.sheetKind = 'lang';
    var body = $('sheetBody');
    $('sheetTitle').textContent = T('langTitle');
    body.innerHTML = '';
    var search = el('input', 'lang-search');
    search.type = 'search';
    search.setAttribute('placeholder', T('searchLang'));
    search.setAttribute('aria-label', T('searchLang'));
    var list = el('div', 'lang-list');
    body.appendChild(search);
    body.appendChild(list);

    function draw(q) {
      list.innerHTML = '';
      var ql = (q || '').toLowerCase();
      var shown = 0;
      var langs = state.langs || [];
      if (!langs.length) {
        /* A row that opens nothing is the fault this screen just had on the device. If the list did
         * not arrive, the sheet still opens and says so, rather than swallowing the press. */
        list.appendChild(el('div', 'empty', 'The language list did not load. Close this and open it again.'));
        return;
      }
      for (var i = 0; i < langs.length; i++) {
        var L = langs[i];
        var nat = String(L.native || L.code || ''), eng = String(L.english || '');
        if (ql && nat.toLowerCase().indexOf(ql) < 0 && eng.toLowerCase().indexOf(ql) < 0 &&
            String(L.code || '').toLowerCase().indexOf(ql) < 0) continue;
        var b = el('button', 'lang-item' + (L.code === state.lang ? ' is-on' : ''));
        b.type = 'button';
        b.setAttribute('data-row', 'lang-' + L.code);
        var left = el('span', null, nat);
        var right = el('span', 'lang-native', L.code === 'en' ? 'EN' : eng);
        b.appendChild(left);
        b.appendChild(right);
        (function (code) {
          on(b, 'click', function () {
            setLang(code, function () { closeSheet(); reportRects(); });
          });
        })(L.code);
        list.appendChild(b);
        shown++;
      }
      if (!shown) list.appendChild(el('div', 'empty', '—'));
    }
    draw('');
    on(search, 'input', function () { draw(search.value); });
    openSheet();
    // The search box does not take focus on open. Focusing it raises the keyboard over the bottom
    // half of a 97-language list, which covers the rows a person came to tap and - on 2026-12-14 -
    // made the gate's "close the keyboard" BACK press close the whole sheet instead, so the language
    // never switched and every step after it read a screen that was no longer there. A search box
    // that waits to be tapped is the whole of the fix.
    reportRects();
    setTimeout(reportRects, 700);
  }

  /* ------------------------------------------------------------------ settings */

  /* One surface for the things a person sets once. A row that cannot do anything is not drawn:
   * a settings row that opens nothing is worse than no row at all. */
  function settingsRow(name, label, value, act) {
    var r = el('button', 'set-row');
    r.type = 'button';
    // the name the gate presses this row by; the page reports where the row actually landed
    if (name) r.setAttribute('data-row', name);
    r.appendChild(el('span', 'set-label', label));
    r.appendChild(el('span', 'set-value', value || ''));
    if (act) on(r, 'click', act); else r.disabled = true;
    return r;
  }

  function langName() {
    var list = state.langs || [], i;
    for (i = 0; i < list.length; i++) {
      if (list[i].code === state.lang) return list[i].native || list[i].english || list[i].code;
    }
    return state.lang;
  }

  function modeName() {
    var m = currentMode();
    return T(m === 'dark' ? 'themeDark' : m === 'light' ? 'themeLight' : 'themeSystem');
  }

  function arrivalsWanted() {
    try {
      if (window.FerryNative && window.FerryNative.notifyArrivals) return !!window.FerryNative.notifyArrivals();
    } catch (e) {}
    try { return localStorage.getItem('ferry.notifyArrivals') !== '0'; } catch (e) { return true; }
  }

  /* A backup is only a backup if the person can hold it and put it back. Restore replaces: a
   * restore that leaves the old settings behind is not a restore. */
  function prefsSnapshot() {
    var out = { app: 'FERRY', savedAt: new Date().toISOString(), notifyArrivals: arrivalsWanted() };
    try { out.lang = localStorage.getItem('ferry.lang') || 'en'; } catch (e) {}
    try { out.mode = localStorage.getItem('ferry.mode') || 'system'; } catch (e) {}
    return out;
  }

  function openBackupSheet() {
    /* Same rule as the language sheet: this is its own sheet, so a repaint of the settings sheet
     * must not land on top of it - and it reports where its two controls are, because a screen whose
     * controls were never reported cannot be pressed. On the device gate that read as "restore is
     * not on it" while the backup sheet was open and Save was working. */
    state.sheetKind = 'backup';
    $('sheetTitle').textContent = T('setBackup');
    var body = $('sheetBody');
    body.innerHTML = '';
    var wrap = el('div', 'set');

    var save = el('button', 'set-row');
    save.type = 'button';
    save.setAttribute('data-row', 'save');
    save.appendChild(el('span', 'set-label', T('setBackupSave')));
    on(save, 'click', function () {
      var where = '';
      try {
        if (window.FerryNative && window.FerryNative.saveSettings) {
          where = window.FerryNative.saveSettings(JSON.stringify(prefsSnapshot(), null, 2));
        }
      } catch (e) {}
      toast(where ? T('setBackupSaved', { where: where }) : T('setBackupFailed'));
    });
    wrap.appendChild(save);

    var restore = el('button', 'set-row');
    restore.type = 'button';
    restore.setAttribute('data-row', 'restore');
    restore.appendChild(el('span', 'set-label', T('setBackupRestore')));
    var pick = el('input');
    pick.type = 'file';
    pick.accept = 'application/json,.json';
    pick.hidden = true;
    on(restore, 'click', function () { pick.click(); });
    on(pick, 'change', function () {
      var f = pick.files && pick.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var data;
        try { data = JSON.parse(String(r.result)); } catch (e) { toast(T('setBackupBad')); return; }
        if (!data || data.app !== 'FERRY') { toast(T('setBackupBad')); return; }
        try {
          if (typeof data.lang === 'string') localStorage.setItem('ferry.lang', data.lang);
          if (typeof data.mode === 'string') localStorage.setItem('ferry.mode', data.mode);
          if (typeof data.notifyArrivals === 'boolean') {
            localStorage.setItem('ferry.notifyArrivals', data.notifyArrivals ? '1' : '0');
            if (window.FerryNative && window.FerryNative.setNotifyArrivals) window.FerryNative.setNotifyArrivals(data.notifyArrivals);
          }
        } catch (e) {}
        toast(T('setBackupRestored'));
        setTimeout(function () { location.reload(); }, 900);
      };
      r.readAsText(f);
    });
    wrap.appendChild(restore);
    wrap.appendChild(pick);
    body.appendChild(wrap);
    openSheet();
    reportRects();
    setTimeout(reportRects, 700);
  }

  /* THE PHONE'S ROUTE. This file is one page for two platforms, and on a phone the bridge is the side
   * that downloads and hashes the apk, so it is handed the route to ask. The desktop shell never reads
   * this value: it carries its own route for its own platform and is called with no arguments at all,
   * because a computer that installs what the page names is a computer that installs anything the page
   * names. Until 2026-12-23 the desktop was handed this android route and offered an apk it could not
   * run, from a button that had no install call behind it. */
  var FEED_URL = 'https://aethon-dl.aethongroup.workers.dev/version/ferry/android';
  var upd = { state: 'idle', info: null };

  function updLabel() {
    if (upd.state === 'new') return T('setUpdNew');
    if (upd.state === 'none') return T('setUpdNone');
    if (upd.state === 'nofeed') return T('setUpdNoFeed');
    if (upd.state === 'transfer' || upd.state === 'busy') return T('setUpdTransfer');
    if (upd.state === 'error') return T('setUpdError');
    if (upd.state === 'installing') return T('setUpdInstalling');
    if (upd.state === 'failed') return T('setUpdFailed');
    return T('setUpdChecking');
  }

  function checkUpdate() {
    upd.state = 'checking';
    try {
      // An update this page cannot finish installing is not offered: both members have to be there,
      // because a row the page can draw and the shell cannot install is the 0.1.23 desktop, whose
      // Update button did nothing at all.
      var nat = window.FerryNative;
      if (!(nat && nat.checkUpdate && nat.installUpdate)) { upd.state = 'nofeed'; return; }
      // THE DESKTOP SHELL READS ITS OWN ROUTE AND INSTALLS ONLY WHAT IT VERIFIED, so it is asked with
      // nothing. The phone is handed the route because the phone's installer is the side that hashes
      // the apk it downloads - the same rule one layer down, not a second one.
      if (isDesktopShell()) nat.checkUpdate();
      else nat.checkUpdate(FEED_URL);
    } catch (e) { upd.state = 'error'; }
  }

  /* what the native side reports back, one word at a time */
  window.__upd = function (kind, a, b, c) {
    if (kind === 'feed') {
      var f = null;
      try { f = JSON.parse(a); } catch (e) { f = null; }
      upd.info = f;
      // Only an ordered version can answer "is this newer". The router has published hash versions
      // before, and a hash compared to a hash is a coin toss - so an offer is made only when both
      // sides parse as versions and the far side is strictly greater. Saying "up to date" when the
      // comparison cannot be made is the safe wrong answer; offering a build that is not newer is not.
      var mine = semver((state.info && state.info.version) || '');
      var theirs = f ? semver(f.version) : null;
      if (mine && theirs && compareSemver(theirs, mine) > 0) upd.state = 'new';
      else upd.state = 'none';
    } else if (kind === 'nofeed') {
      upd.state = 'nofeed';
    } else if (kind === 'needsource' || kind === 'noperm') {
      upd.state = 'error';
    } else if (kind === 'transfer' || kind === 'busy') {
      upd.state = 'transfer';
    } else if (kind === 'installing' || kind === 'confirm' || kind === 'verifying') {
      upd.state = 'installing';
    } else if (kind === 'installed') {
      upd.state = 'none';
    } else if (kind === 'failed' || kind === 'badhash') {
      upd.state = 'failed';
    }
    if (state.settingsOpen && (state.sheetKind === 'settings' || !state.sheetKind)) openSettingsSheet();
  };

  function openUpdate() {
    if (upd.state === 'new' && upd.info && upd.info.url) {
      try {
        // NO ARGUMENTS ON A COMPUTER. The url, the hash and the file name belong to the shell, which
        // read them from its own route and hashes the bytes before it runs anything. The phone is
        // handed the row it drew, because its installer downloads and verifies the apk itself.
        var nat = window.FerryNative;
        if (nat && nat.installUpdate) {
          if (isDesktopShell()) nat.installUpdate();
          else nat.installUpdate(upd.info.url, upd.info.sha256 || '', 0, upd.info.file || '');
        }
      } catch (e) {}
      return;
    }
    checkUpdate();
    openSettingsSheet();
  }

  /* 0.1.7 -> [0,1,7]; anything else (a content hash, a tag) -> null */
  function semver(v) {
    var m = String(v || '').trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)$/);
    return m ? [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)] : null;
  }

  function compareSemver(a, b) {
    for (var i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1; }
    return 0;
  }

  /* The version row carries both: the ordered number a person can compare, and the build id the
   * bytes answer to. */
  function dirName() {
    var now = (window.FerryDirs && window.FerryDirs.get()) || 'radar';
    return T('dir_' + now);
  }

  /* Which screen the phone shows: the phase screen, or one of the three directions he adopted.
   * The phase screen is the default because it is the one he asked for - a radar while it looks,
   * a transfer while it moves - and the three directions stay one tap away in settings. */
  function screenMode() {
    try { return localStorage.getItem('ferry.screen') || 'soft'; } catch (e) { return 'soft'; }
  }
  function screenName() {
    var m = screenMode();
    if (m === 'phases') return T('screen_phases');
    if (m === 'mix') return T('screen_mix');
    if (m === 'soft') return T('screen_soft');
    return T('dir_' + m);
  }
  function applyScreen() {
    var m = screenMode();
    if (window.FerrySoft) window.FerrySoft.setActive(m === 'soft');
    if (window.FerryMix) window.FerryMix.setActive(m === 'mix');
    if (window.FerryPhases) window.FerryPhases.setActive(m === 'phases');
    if (window.FerryDirs) {
      window.FerryDirs.setActive(m !== 'phases' && m !== 'mix' && m !== 'soft');
      if (m !== 'phases' && m !== 'mix' && m !== 'soft') window.FerryDirs.set(m);
    }
  }

  function versionText() {
    var v = (state.info && state.info.version) || '—';
    var build = '';
    try {
      var meta = document.querySelector('meta[name="build"]');
      if (meta) build = meta.getAttribute('content') || '';
    } catch (e) {}
    return 'FERRY ' + v + (build ? ' · ' + build : '');
  }

  function openSettingsSheet() {
    state.sheetKind = 'settings';
    $('sheetTitle').textContent = T('setTitle');
    var body = $('sheetBody');
    body.innerHTML = '';
    var wrap = el('div', 'set');
    wrap.appendChild(settingsRow('language', T('setLang'), langName(), function () { openLangSheet(); }));
    // which of the three directions this phone shows; each is a full screen, and the choice is the
    // person's, so it survives a restart
    wrap.appendChild(settingsRow('direction', T('setDirection'), screenName(), function () {
      var ds = ['soft', 'mix', 'phases'].concat((window.FerryDirs && window.FerryDirs.dirs) || ['radar']);
      var now = screenMode();
      var at = ds.indexOf(now);
      var next = ds[(at + 1) % ds.length];
      try { localStorage.setItem('ferry.screen', next); } catch (e) {}
      applyScreen();
      openSettingsSheet();
    }));
    // the theme changes under the sheet, so redraw it to show the value it landed on
    wrap.appendChild(settingsRow('appearance', T('setLook'), modeName(), function () { cycleMode(); openSettingsSheet(); }));
    // turning it on asks the system for permission at that moment, which is when the reason for it
    // is on screen; the row is redrawn either way so it shows what was actually chosen
    /* On a computer there is nothing behind this row: the shell posts no notifications and has no
     * permission to ask for, so a switch here would change a stored flag and nothing else. It says so
     * and opens the screen that explains what the app can and cannot reach. */
    if (isDesktopShell()) {
      wrap.appendChild(settingsRow('notifications', T('setNotif'), T('setNotifNA'), function () { openPermSheet(); }));
    } else wrap.appendChild(settingsRow('notifications', T('setNotif'), arrivalsWanted() ? T('setNotifOn') : T('setNotifOff'), function () {
      var want = !arrivalsWanted();
      if (want) { try { if (window.FerryNative && window.FerryNative.askNotifications) window.FerryNative.askNotifications(); } catch (e) {} }
      try { if (window.FerryNative && window.FerryNative.setNotifyArrivals) window.FerryNative.setNotifyArrivals(want); } catch (e) {}
      try { localStorage.setItem('ferry.notifyArrivals', want ? '1' : '0'); } catch (e) {}
      openSettingsSheet();
    }));
    wrap.appendChild(settingsRow('backup', T('setBackup'), '', function () { openBackupSheet(); }));
    wrap.appendChild(settingsRow('update', T('setUpd'), updLabel(), function () { openUpdate(); }));
    wrap.appendChild(settingsRow('version', T('setVersion'), versionText(), null));
    body.appendChild(wrap);
    state.settingsOpen = true;
    openSheet();
  }

  /* Where this page's own controls are, in device pixels, told to the app so the gate can press
   * them. A WebView's insides are not in the accessibility tree, so the gate used to press
   * coordinates read off an earlier frame - and those stop being true the moment the layout changes.
   * Switching to Arabic mirrors the header and re-wraps every row, which is exactly what the gate
   * does before it presses them; on 2026-12-12 that made four different rows press the access icon
   * and photograph the same sheet four times, and the run reported four rows working. */
  /* The gate's forced address state, and only the gate's. It needs BOTH parameters and it says so
   * by name when one is missing, so a real run - which loads the bare URL the app builds - can never
   * land in this state by accident, and a URL that asks for it alone is told why it was refused.
   * The gate needs it because an emulator always has a LAN address, and a state that can only be
   * photographed once on one phone is a state nobody checks again. */
  function applyAddrOverride(data) {
    try {
      var m = /[?&]addrstate=([a-z]+)/.exec(location.search);
      if (!m) return data;
      if (!/[?&]testmode=addr/.test(location.search)) {
        console.log('FERRY: addrstate ignored - testmode=addr is required and was not given');
        return data;
      }
      var want = m[1];
      if (want === 'carrier') {
        data.addresses = [{ iface: 'rmnet_data0', address: '10.180.62.110', url: 'http://10.180.62.110:8080/', kind: 'carrier' }];
        data.usable = []; data.main = null;
      } else if (want === 'wifi') {
        data.addresses = [{ iface: 'wlan0', address: '192.168.1.42', url: 'http://192.168.1.42:8080/', kind: 'wifi' }];
        data.usable = data.addresses.slice(); data.main = data.addresses[0];
      } else if (want === 'none') {
        data.addresses = []; data.usable = []; data.main = null;
      } else {
        console.log('FERRY: addrstate=' + want + ' is not one of carrier, wifi, none - ignored');
      }
      console.log('FERRY: addrstate forced to ' + want + ' (test mode)');
      return data;
    } catch (e) { return data; }
  }

  function reportRects() {
    try {
      if (!(window.FerryNative && window.FerryNative.mark)) return;
      var dpr = window.devicePixelRatio || 1, out = {};
      /* A control is reported when a thumb could land on it: laid out, and with its centre inside
       * the window. Two reasons, and the second is the one that mattered.
       *  - The report is one logcat line and Android cuts a line at about 4000 bytes. With the
       *    language sheet open the report was 5017 bytes, so it arrived cut in half, the gate's jq
       *    could not read it, and it kept the previous report - the settings screen. Eight presses
       *    of "Arabic" were made against a screen that had already gone. A report of the ten rows a
       *    thumb can actually reach is both smaller than the limit and true about the screen.
       *  - A control scrolled out of view cannot be pressed by its centre, and a report that gives
       *    a coordinate for it hands the gate the stale-coordinate bug it has already had twice. */
      var reachable = function (r) {
        if (!r.width || !r.height) return false;
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        return cx >= 0 && cy >= 0 && cx <= window.innerWidth && cy <= window.innerHeight;
      };
      var add = function (name, node) {
        if (!node || !node.getBoundingClientRect) return;
        var r = node.getBoundingClientRect();
        if (!reachable(r)) return;
        out[name] = [Math.round((r.left + r.width / 2) * dpr), Math.round((r.top + r.height / 2) * dpr)];
      };
      var named = document.querySelectorAll('[data-row]');
      for (var i = 0; i < named.length; i++) add(named[i].getAttribute('data-row'), named[i]);
      // The full rectangle of each control, not just its centre. Two controls whose centres are far
      // apart can still overlap at their edges, and a gate that presses a centre cannot tell that it
      // hit the neighbour: on 2026-12-14 the folder press opened the file picker and nothing in the
      // report could say whether the targets overlapped.
      var rects = {};
      var rectOf = function (name, node) {
        if (!node || !node.getBoundingClientRect) return;
        var r = node.getBoundingClientRect();
        if (!reachable(r)) return;
        rects[name] = [Math.round(r.left * dpr), Math.round(r.top * dpr), Math.round(r.width * dpr), Math.round(r.height * dpr)];
      };
      for (var j = 0; j < named.length; j++) rectOf(named[j].getAttribute('data-row'), named[j]);
      out.rects = rects;
      /* Where this viewport starts on the screen. A control's centre above is inside the page; the
       * press is delivered to the screen. The app knows the difference and says it here, so the
       * report carries a coordinate that can be pressed rather than one that has to be translated
       * by whoever remembers the status bar. A browser has no shell, so the origin is nothing. */
      var origin = [0, 0];
      try {
        if (window.FerryNative && window.FerryNative.webOrigin) {
          var parts = String(window.FerryNative.webOrigin()).split(',');
          origin = [parseInt(parts[0], 10) || 0, parseInt(parts[1], 10) || 0];
        }
      } catch (e) {}
      out.origin = origin;
      // The two controls that open the phone's pickers. They were the last things on the page the
      // gate still pressed by a coordinate read off an old frame, and on 2026-12-12 that coordinate
      // was "Choose files": the run drove the file picker, waited for a Download row the file picker
      // never has, and called a live screen a stall for three runs. A control the page can name is a
      // control the gate can press.
      // The ring is a shape, not a control, and it is reported so the gate can say whether it is
      // there: a ring that renders at zero height is invisible on the screen and invisible in every
      // check that only looks for controls.
      add('ring', document.querySelector('.ph-ring') || document.querySelector('.mx-ring'));
      // The ring's size is reported whether or not it has one, so a ring that is not on screen says
      // why instead of just being absent: "no ring" and "a ring with no height" are different faults
      // and the gate cannot tell them apart from a missing key.
      try {
        // The ring that is measured is the biggest one on the page, and the report names it. On the
        // device the radar measured 281x281 while the ring measured 2x2, which can only be true if
        // querySelector('.ph-ring') returned something other than the ring a person can see. The
        // report now measures the largest ring, says how many there are, and gives the chain of
        // parents it sits in, so the next run names the element instead of leaving it to inference.
        var rings = document.querySelectorAll('.ph-ring, .mx-ring');
        var ringEl = null, bestArea = -1;
        for (var ri = 0; ri < rings.length; ri++) {
          var rb2 = rings[ri].getBoundingClientRect();
          var area = rb2.width * rb2.height;
          if (area > bestArea) { bestArea = area; ringEl = rings[ri]; }
        }
        out.ringcount = rings.length;
        if (ringEl) {
          var rr = ringEl.getBoundingClientRect();
          out.ringrect = [Math.round(rr.width), Math.round(rr.height)];
          var chain = [], n = ringEl;
          while (n && n !== document.body && chain.length < 8) {
            chain.unshift(String(n.className || n.tagName).slice(0, 40));
            n = n.parentElement;
          }
          out.ringpath = chain.join(' > ');
        } else {
          out.ringrect = 'no-element';
        }
      } catch (e) { out.ringrect = 'error'; }
      // The window's own size, because a ring of 2x2 with its centre on the middle of the screen is
      // what an inset:0 box looks like inside a parent of no width, and the parent's width is
      // min(92vw,380px) - zero exactly when the window is zero wide. Without this the report cannot
      // tell "the ring is not drawn" from "the page had no width when it was measured".
      /* The picked screen has no ring until a file moves; what fills the top of it then is the card
       * carrying the code. Its size is reported the same way the ring's is, so the gate can assert
       * that the top of the screen is a real shape and not a gap, on whichever state is in front. */
      try {
        var qrCard = document.querySelector('[data-row="qr"]');
        if (qrCard) {
          var qr = qrCard.getBoundingClientRect();
          out.qrrect = [Math.round(qr.width), Math.round(qr.height)];
        } else out.qrrect = 'no-element';
      } catch (e) { out.qrrect = 'error'; }
      /* The third shape the top of the send screen can be: no address, so no code, and the card
       * that says why plus the control that opens the hotspot settings. Reported so the gate can
       * tell "this state is the hotspot state" from "the top of the screen is empty". */
      try {
        var naCard = document.querySelector('[data-row="noaddr"]');
        if (naCard) {
          var na = naCard.getBoundingClientRect();
          out.noaddrrect = [Math.round(na.width), Math.round(na.height)];
        } else out.noaddrrect = 'no-element';
      } catch (e) { out.noaddrrect = 'error'; }
      out.vw = window.innerWidth; out.vh = window.innerHeight;
      // The engine the page is actually running on. `dumpsys webviewupdate` names a package and its
      // version, which on the emulator said 83 while a flex gap rendered - so the package is not
      // proof of the engine. The user agent is the engine, because it is the one rendering.
      try {
        var um = /Chrome\/(\d+)/.exec(navigator.userAgent || '');
        out.engine = um ? Number(um[1]) : 0;
      } catch (e) {}
      // What the engine can actually do, asked of the engine. The user agent said 83 on the gate's
      // device while a flex gap rendered, and `dumpsys webviewupdate` named the same 83 - so neither
      // is evidence of what renders. CSS.supports is: it answers for the engine that is drawing the
      // page, and it is what the floor in gate-common/engine-floor.json should be set from.
      try {
        out.supports = {
          inset: CSS.supports('inset', '0'),
          gap: CSS.supports('gap', '0'),
          'aspect-ratio': CSS.supports('aspect-ratio', '1'),
          'logical': CSS.supports('margin-inline-start', '0'),
          'has': CSS.supports('selector(:has(*))'),
          'color-mix': CSS.supports('color', 'color-mix(in srgb, red, blue)'),
          'dvh': CSS.supports('height', '100dvh')
        };
      } catch (e) {}
      // The radar's own box and the width CSS gave it. On the device the ring measured 2x2 with the
      // window 360 wide, which is only possible if the ring's containing block has no width; this
      // says which box that is and what the stylesheet computed for it, instead of inferring it.
      try {
        var radarEl = document.querySelector('.ph-radar');
        if (radarEl) {
          var rb = radarEl.getBoundingClientRect();
          out.radarrect = [Math.round(rb.width), Math.round(rb.height)];
          out.radarw = getComputedStyle(radarEl).width;
        }
      } catch (e) {}
      add('files', document.getElementById('btnFiles'));
      add('folder', document.getElementById('btnFolder'));
      add('settings', document.getElementById('btnSettings'));
      add('access', document.getElementById('btnPerm'));
      add('lang', document.getElementById('btnLang'));
      add('theme', document.getElementById('btnTheme'));
      // what the app is in, not what was asked for: the gate presses "Arabic" by name and has to be
      // able to tell that Arabic is what happened. On 2026-12-12 it pressed a row it believed was
      // Arabic, the app came up in Spanish, and the step still read "pressing Arabic applied a language".
      out.langcode = String(state.lang || '');
      // What the screen says about the address, so the gate can assert the words rather than that
      // something rendered. A gate that can only see that a screen drew cannot tell whether the
      // screen is telling the truth.
      out.addrstate = String(state.addrState || '');
      out.moving = state.moving ? 1 : 0;
      out.addrwords = String(state.addrWords || '');
      // which candidate look is on the page, if any - empty when the address asked for none, which
      // is the state a person's own build is always in
      out.style = String(document.documentElement.getAttribute('data-style') || '');
      // The line has to arrive whole or the gate reads a report from an older screen. If it is still
      // too long with the rectangles in it, the centres are the half the presses need and the
      // rectangles are the half that can go.
      var body = JSON.stringify(out);
      if (body.length > 3500 && out.rects) {
        out.rects = null;
        body = JSON.stringify(out);
      }
      window.FerryNative.mark(body);
    } catch (e) {}
  }

  function openSheet() { $('sheet').hidden = false; reportRects(); }

  /* The viewport changes size when the keyboard opens or closes, and every control below it moves
   * with it. Reporting on a timer missed that on 2026-12-12: the gate pressed the row it had been
   * told was Arabic and the app came up in Spanish, because the positions were from before the
   * keyboard was there. A resize is the event that says the layout moved, so that is when the page
   * says where things are now. */
  try { window.addEventListener('resize', function () { setTimeout(reportRects, 150); }); } catch (e) {}
  /* A sheet that is scrolled moves its own controls without resizing the window, so nothing above
   * fires and the last positions the gate holds describe a screen that has moved on. On 2026-12-13
   * that is exactly what happened: the access sheet's stop control sits at y=1675 on a 1280-tall
   * screen, the gate swiped six times and was told, six times, the same stale position, and a
   * control that had come into view two swipes earlier was reported as never appearing. Scrolling
   * is the event that says the sheet's own layout moved, so that is when the page says where things
   * are now. */
  try {
    // On the document, in the capture phase. The scrolling element is .sheet-body inside the sheet,
    // not the sheet itself, and a scroll event does not bubble: the first version listened on #sheet
    // and was told nothing at all, so the gate swiped a sheet six times and kept being handed the
    // position from before the first swipe. Capture sees every scroll, wherever it happens.
    var rectTimer = 0;
    document.addEventListener('scroll', function () {
      clearTimeout(rectTimer);
      rectTimer = setTimeout(reportRects, 120);
    }, true);
  } catch (e) {}
  function closeSheet() { $('sheet').hidden = true; state.permOpen = false; state.settingsOpen = false; state.sheetKind = null; }

  /* ------------------------------------------------------------------ access
   *
   * The screen the phone was missing. It says what FERRY can reach (what you pick), what it cannot
   * (the rest of the device), and the one thing it may ask for - notifications - with the real
   * Android prompt behind a button and the real answer shown next to it. Anything the app merely
   * declares is described for what it is, not dressed up as a choice nobody is making.
   */

  /* The shell marks the frame it loads, because the preload bridge is not in this frame: on a computer
   * the page runs inside the shell's iframe and window.FerryNative is undefined there, so asking the
   * bridge who we are answers nothing. The marker is the shell's own query. */
  function isDesktopShell() {
    try {
      if (/[?&]shell=1(&|$)/.test(String(location.search || ''))) return true;
      return !!(window.FerryNative && window.FerryNative.platform && window.FerryNative.platform() === 'desktop');
    } catch (e) { return false; }
  }

  function permState() {
    var st = { sdk: 0, notifications: 'notneeded', native: false };
    try {
      if (window.FerryNative && window.FerryNative.permState) {
        var got = JSON.parse(window.FerryNative.permState());
        if (got && got.notifications) { st = got; st.native = true; }
      }
    } catch (e) {}
    return st;
  }

  /* The app calls this after the system dialog is answered or the person comes back from settings,
   * so the chip tells the truth without a reload. */
  window.FerryPerm = function (p) {
    if (p && p.notifications) state.perm = p;
    if (state.permOpen) renderPerm();
  };

  function permSection(titleKey, bodyKey) {
    var sec = el('section', 'perm-sec');
    sec.appendChild(el('h3', 'perm-h', T(titleKey)));
    sec.appendChild(el('p', 'perm-p', T(bodyKey)));
    return sec;
  }

  /* One permission, as the phone actually answered it. The chip is the answer, never a wish:
   * granted, not asked yet, refused, refused for good, or not a thing on this Android. */
  function permRow(name, why, state, ask, settings) {
    var row = el('div', 'perm-ask');
    var top = el('div', 'perm-ask-top');
    top.appendChild(el('span', 'perm-name', name));
    var chip = el('span', 'perm-chip');
    var act = null;
    if (state === 'granted') { chip.className = 'perm-chip is-ok'; chip.textContent = T('permNotifGranted'); }
    else if (state === 'blocked') { chip.className = 'perm-chip is-warn'; chip.textContent = T('permNotifBlocked'); act = T('permOpenSettings'); }
    else if (state === 'denied') { chip.className = 'perm-chip is-warn'; chip.textContent = T('permNotifDenied'); act = T('permAskNow'); }
    else if (state === 'askable') { chip.className = 'perm-chip is-none'; chip.textContent = T('permNotifAskable'); act = T('permAskNow'); }
    else { chip.className = 'perm-chip is-none'; chip.textContent = T('permNotifNotNeeded'); }
    top.appendChild(chip);
    row.appendChild(top);
    row.appendChild(el('p', 'perm-p', why));
    if (act) {
      var b = el('button', 'btn tiny', act);
      b.type = 'button';
      on(b, 'click', function () {
        try { if (state === 'blocked') settings(); else ask(); } catch (e) {}
      });
      row.appendChild(b);
    }
    return row;
  }

  function renderPerm() {
    var body = $('sheetBody');
    body.innerHTML = '';
    var wrap = el('div', 'perm');
    wrap.appendChild(el('p', 'perm-sub', T('permSub')));
    wrap.appendChild(permSection('permReachTitle', 'permReach'));
    wrap.appendChild(permSection('permNoReachTitle', 'permNoReach'));

    var st = state.perm || permState();
    var ask = el('section', 'perm-sec');
    ask.appendChild(el('h3', 'perm-h', T('permAskTitle')));
    if (!st.native) {
      ask.appendChild(el('p', 'perm-p', T('permNoAsk')));
      /* The browser owns this prompt, so the only honest thing to print is what the browser itself
       * says: granted, refused, or not asked yet. No button of ours stands in for it - the prompt
       * appears when scan is pressed, which is when the camera is wanted. */
      var camRow = permRow(T('permCamName'), T('permCamWhy'), 'askable', function () {}, function () {});
      var camBtn = camRow.querySelector('.btn');
      if (camBtn) camBtn.parentNode.removeChild(camBtn);
      ask.appendChild(camRow);
      try {
        if (navigator.permissions && navigator.permissions.query) {
          navigator.permissions.query({ name: 'camera' }).then(function (p) {
            var chip = camRow.querySelector('.perm-chip');
            if (!chip) return;
            if (p.state === 'granted') { chip.className = 'perm-chip is-ok'; chip.textContent = T('permNotifGranted'); }
            else if (p.state === 'denied') { chip.className = 'perm-chip is-warn'; chip.textContent = T('permNotifDenied'); }
            else { chip.className = 'perm-chip is-none'; chip.textContent = T('permNotifAskable'); }
          }).catch(function () {});
        }
      } catch (e) {}
    } else {
      ask.appendChild(permRow(T('permNotifName'), T('permNotifWhy'), st.notifications,
        function () { window.FerryNative.askNotifications(); },
        function () { window.FerryNative.openNotificationSettings(); }));
      ask.appendChild(permRow(T('permFilesName'), T('permFilesWhy'), st.files,
        function () { if (window.FerryNative.askFiles) window.FerryNative.askFiles(); },
        function () { if (window.FerryNative.openAppSettings) window.FerryNative.openAppSettings(); }));
    }
    wrap.appendChild(ask);

    /* Stopping is a thing a person does on purpose, so it lives where the app explains itself and
     * it says what happens to the transfer that is already running. Force-stopping the app from
     * Android's own screen is not the door this product offers. */
    var serve = el('section', 'perm-sec');
    serve.appendChild(el('h3', 'perm-h', T('permServeTitle')));
    serve.appendChild(el('p', 'perm-p', T('permServeWhy')));
    if (window.FerryNative && window.FerryNative.stopServing) {
      var sb = el('button', 'btn tiny', T('permServeStop'));
      sb.type = 'button';
      // named so the gate can press it the way a person does: the notification has no stop action
      // any more, so this is the only stop there is, and it has to be reachable by name.
      sb.setAttribute('data-row', 'serve-stop');
      on(sb, 'click', function () {
        try { window.FerryNative.stopServing(); } catch (e) {}
        sb.disabled = true;
        serve.appendChild(el('p', 'perm-p', T('permServeAfter')));
      });
      serve.appendChild(sb);
    }
    wrap.appendChild(serve);
    wrap.appendChild(permSection('permNeverTitle', 'permNever'));
    wrap.appendChild(permSection('permUsesTitle', 'permUses'));
    body.appendChild(wrap);
  }

  function openPermSheet() {
    $('sheetTitle').textContent = T('permTitle');
    state.permOpen = true;
    state.perm = permState();
    renderPerm();
    openSheet();
  }

  /* ------------------------------------------------------------------ QR */

  function drawQR(target, text, size) {
    target.innerHTML = '';
    if (!window.FerryQR) return false;
    var m = window.FerryQR.encode(text);
    if (!m) return false;
    var n = m.length;
    var quiet = 4;
    var total = n + quiet * 2;
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + total + ' ' + total);
    svg.setAttribute('width', String(size || total));
    svg.setAttribute('height', String(size || total));
    svg.setAttribute('shape-rendering', 'crispEdges');
    var bg = document.createElementNS(svgNS, 'rect');
    bg.setAttribute('width', String(total));
    bg.setAttribute('height', String(total));
    bg.setAttribute('fill', '#ffffff');
    svg.appendChild(bg);
    var d = '';
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        if (m[y][x]) d += 'M' + (x + quiet) + ' ' + (y + quiet) + 'h1v1h-1z';
      }
    }
    var path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', '#071018');
    svg.appendChild(path);
    target.appendChild(svg);
    return true;
  }

  function showQRSheet() {
    var info = state.info || {};
    var url = info.addresses && info.addresses.length ? info.addresses[0].url : location.href;
    $('sheetTitle').textContent = T('qrTitle');
    var body = $('sheetBody');
    body.innerHTML = '';
    var wrap = el('div', 'qr-big');
    var frame = el('div', 'frame');
    wrap.appendChild(frame);
    body.appendChild(wrap);
    // No address under the code: the code is the way in, and an address on screen is the one thing
    // he ruled out. The QR still carries the address; nothing prints it.
    drawQR(frame, url, 300);
    openSheet();
  }

  /* ------------------------------------------------------------------ info */

  /* The page is the app on Android and the window on desktop, and a web page in a browser. Privacy
   * and Terms are a web page's business: inside the app there is no address bar and no page to
   * leave, so the two links are hidden there rather than shipped as dead ends. */
  function hideChrome() {
    try {
      if (window.FerryNative) {
        var links = document.querySelector('.foot-links');
        if (links) links.hidden = true;
      }
    } catch (e) {}
  }

  function renderInfo() {
    var info = state.info;
    if (!info) return;
    var url = info.addresses && info.addresses.length ? info.addresses[0].url : '';
    $('addr').textContent = url ? url.replace(/\/$/, '') : T('noAddress');
    $('deviceName').textContent = info.device || '—';
    $('verChip').textContent = info.version || '—';
    // the version is not drawn on the screen any more: the build id belongs in the settings row,
    // where it already is, and nowhere on a screen a person looks at while moving files
    drawQR($('qrBox'), url || location.href, 108);
    var p = document.querySelector('.foot a[href^="privacy"]');
    if (p) p.setAttribute('title', T('privacy'));
  }

  function loadInfo(cb) {
    getJSON('/api/info', function (err, data) {
      if (data) data = applyAddrOverride(data);
      if (!err && data) state.info = data;
      renderInfo();
      if (cb) cb();
    });
  }

  /* ------------------------------------------------------------------ tabs */

  /* The main screen is one page now - devices, in flight, done - so there are no panes to switch
   * between. What each tab used to load is loaded here, on the screen the person is already on. */
  /* 04's shell: one segment at a time. The two lists that used to have their own tabs live under
   * Devices, where they belong: they are things this device holds. */
  function showPane(name) {
    hideToast();
    var segs = { sending: 'seg-sending', done: 'seg-done', devices: 'seg-devices' };
    var panes = { sending: 'pane-sending', done: 'pane-done', devices: 'pane-devices' };
    for (var k in segs) {
      var b = $(segs[k]);
      if (b) {
        b.className = 'seg-btn' + (k === name ? ' is-on' : '');
        b.setAttribute('aria-selected', k === name ? 'true' : 'false');
      }
      var pn = $(panes[k]);
      if (pn) pn.hidden = k !== name;
    }
    if (name === 'devices') { loadShare(); loadInbox(); }
    loadTransfers();
  }

  /* ---------------------------------------------------------------- devices, in flight, done
   * Everything in these three blocks is drawn from the engine's transfer log. A device is never
   * invented: it exists because a transfer record names it. Nothing is drawn as moving unless the
   * page is actually moving it. */

  function peerOf(t) {
    var p = t && (t.from || t.to || '');
    p = String(p || '');
    if (p === '127.0.0.1' || p === '::1' || p === 'localhost' || p === '') return '';
    return p;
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

  function devIcon() {
    return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<rect x="3" y="5" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<path d="M8 20h8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  }

  function renderDevices() {
    var list = $('devList'); if (!list) return;
    var seen = {}, order = [];
    var rows = (state.transfers || []);
    for (var i = 0; i < rows.length; i++) {
      var t = rows[i], peer = peerOf(t);
      if (!peer) continue;
      if (!seen[peer]) { seen[peer] = { peer: peer, count: 0, at: 0 }; order.push(peer); }
      seen[peer].count++;
      if (t.at && t.at > seen[peer].at) seen[peer].at = t.at;
    }
    order.sort(function (a, b) { return (seen[b].at || 0) - (seen[a].at || 0); });
    list.innerHTML = '';
    for (var j = 0; j < order.length; j++) {
      var d = seen[order[j]];
      var row = el('div', 'dev-row' + (d.at && Date.now() - d.at < 120000 ? ' is-live' : ''));
      var ic = el('div', 'dev-ic'); ic.innerHTML = devIcon();
      var body = el('div', 'dev-body');
      var nm = el('div', 'dev-name', d.peer);
      var meta = el('div', 'dev-meta', T('lastSeen', { when: agoText(d.at) }) + ' · ' +
        T(d.count === 1 ? 'fileCountOne' : 'fileCount', { n: d.count }));
      body.appendChild(nm); body.appendChild(meta);
      row.appendChild(ic); row.appendChild(body);
      list.appendChild(row);
    }
    if ($('devEmpty')) $('devEmpty').hidden = order.length > 0;
    var pairName = $('pairName'), pairDot = $('pairDot');
    if (pairName && pairDot) {
      if (order.length) {
        pairName.textContent = T('pairedWith', { peer: order[0] });
        pairDot.className = 'pair-dot is-on';
      } else {
        pairName.textContent = T('notPaired');
        pairDot.className = 'pair-dot';
      }
    }
  }

  function renderDone() {
    var list = $('doneList'); if (!list) return;
    var rows = (state.transfers || []).slice(-6).reverse();
    list.innerHTML = '';
    for (var i = 0; i < rows.length; i++) {
      var t = rows[i], peer = peerOf(t);
      var row = el('div', 'done-row');
      var body = el('div', 'done-body');
      body.appendChild(el('div', 'done-name', t.name || '—'));
      var bits = [fmtBytes(t.size || 0)];
      if (peer) bits.push(t.kind === 'in' ? T('fromPeer', { peer: peer }) : T('toPeer', { peer: peer }));
      if (t.at) bits.push(agoText(t.at));
      body.appendChild(el('div', 'done-meta', bits.join(' · ')));
      row.appendChild(body);
      list.appendChild(row);
    }
    if ($('doneEmpty')) $('doneEmpty').hidden = rows.length > 0;
    if ($('doneCount')) $('doneCount').textContent = rows.length ? String((state.transfers || []).length) : '';
    if ($('flyCount')) $('flyCount').textContent = String((state.queue || []).filter(function (q) {
      return q.status === 'sending' || q.status === 'waiting';
    }).length || '');
  }

  function loadTransfers(cb) {
    getJSON('/api/transfers', function (err, data) {
      if (!err && data && data.transfers) state.transfers = data.transfers;
      renderDevices();
      renderDone();
      // a direction is drawn from the same log, so it is redrawn the moment the log lands rather
      // than at the next tick: the first paint happens before the first read comes back
      try { if (window.FerrySoft) window.FerrySoft.paint(); } catch (e) {}
      try { if (window.FerrySoft) window.FerrySoft.paint(); } catch (e) {}
      try { if (window.FerryDirs) window.FerryDirs.paint(); } catch (e) {}
      try { if (window.FerryPhases) window.FerryPhases.paint(); } catch (e) {}
      try { if (window.FerryMix) window.FerryMix.paint(); } catch (e) {}
      if (cb) cb();
    });
  }

  /* Who else is on this hotspot, asked of the engine directly. This is the only source of the
   * "nearby" list: a device that has the page open is in it, a device that was here yesterday is
   * not, and nothing in it is a history of past transfers. */
  function loadPresent(cb) {
    getJSON('/api/present', function (err, data) {
      state.present = (!err && data && data.present) ? data.present : [];
      /* The screen that lists devices reads this: nearby means on the hotspot now, and this is the
       * only source of it. Kept on the window because the mix screen is a separate module. */
      window.__ferryPresent = state.present;
      try { if (window.FerrySoft) window.FerrySoft.paint(); } catch (e) {}
      try { if (window.FerryMix) window.FerryMix.paint(); } catch (e) {}
      if (cb) cb();
    });
  }

  /* ------------------------------------------------------------------ queue */

  function addFiles(files) {
    if (!files || !files.length) return;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var rel = f.webkitRelativePath || f.relPath || '';
      // a dropped folder keeps its shape; the engine recreates it inside the inbox
      var item = {
        file: f,
        name: f.name,
        rel: rel ? rel.split('/').slice(0, -1).join('/') : '',
        size: f.size,
        sent: 0,
        status: 'waiting',
        rate: 0,
        t0: 0,
        lastT: 0,
        lastBytes: 0
      };
      state.queue.push(item);
      renderQueueItem(item);
    }
    $('queueEmpty').hidden = state.queue.length > 0;
    pump();
  }

  function renderQueueItem(item) {
    if (item.node) return item.node;
    var row = el('div', 'row');
    var name = el('div', 'row-name', item.rel ? item.rel + '/' + item.name : item.name);
    name.title = item.name;
    var meta = el('div', 'row-meta', T('waiting'));
    var acts = el('div', 'row-act');
    var pctEl = el('div', 'row-pct', '');
    var track = el('div', 'bar-track');
    var fill = el('div', 'bar-fill');
    track.appendChild(fill);
    var x = el('button', 'x-btn');
    x.type = 'button';
    x.setAttribute('aria-label', T('cancel'));
    x.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    acts.appendChild(x);
    row.appendChild(pctEl);
    row.appendChild(name);
    row.appendChild(acts);
    row.appendChild(meta);
    row.appendChild(track);
    $('queue').appendChild(row);
    item.node = { row: row, meta: meta, fill: fill, x: x, name: name, pct: pctEl };
    on(x, 'click', function () {
      if (item.status === 'sending') {
        cancelItem(item);
      } else if (item.status === 'failed' || item.status === 'cancelled') {
        item.status = 'waiting';
        item.err = null;
        paint(item);
        pump();
      } else if (item.status === 'done') {
        row.parentNode && row.parentNode.removeChild(row);
        for (var i = 0; i < state.queue.length; i++) {
          if (state.queue[i] === item) { state.queue.splice(i, 1); break; }
        }
        $('queueEmpty').hidden = state.queue.length > 0;
      }
    });
    return row;
  }

  function paint(item) {
    if (!item.node) return;
    var pct = item.size ? Math.min(100, (item.sent / item.size) * 100) : (item.status === 'done' ? 100 : 0);
    item.node.fill.style.width = pct.toFixed(2) + '%';
    if (item.node.pct) item.node.pct.textContent = Math.round(pct) + '%';
    item.node.row.className = 'row' +
      (item.status === 'done' ? ' is-done' : item.status === 'failed' ? ' is-failed' : '');
    var label = fmtBytes(item.sent) + ' / ' + fmtBytes(item.size);
    if (item.status === 'sending') {
      var extra = T('sending');
      if (item.rate > 0) extra += ' · ' + T('rate', { rate: fmtBytes(item.rate) });
      if (item.rate > 0 && item.size > item.sent) {
        extra += ' · ' + T('eta', { eta: fmtDuration((item.size - item.sent) / item.rate) });
      }
      item.node.meta.textContent = label + ' · ' + extra;
    } else if (item.status === 'done') {
      item.node.meta.innerHTML = '';
      item.node.meta.appendChild(document.createTextNode(label + ' · '));
      var ok = el('span', 'ok', T('done'));
      item.node.meta.appendChild(ok);
      if (item.sha) {
        var h = el('span', 'row-meta', ' · ' + T('sha', { hash: item.sha.slice(0, 16) + '…' }));
        h.style.display = 'block';
        h.style.opacity = '.75';
        item.node.meta.appendChild(h);
      }
    } else if (item.status === 'failed') {
      item.node.meta.innerHTML = '';
      item.node.meta.appendChild(document.createTextNode(label + ' · '));
      item.node.meta.appendChild(el('span', 'bad', T('failed')));
      if (item.err) {
        var e = el('div', 'row-meta', item.err);
        e.style.display = 'block';
        e.style.opacity = '.8';
        item.node.meta.appendChild(e);
      }
      item.node.x.setAttribute('aria-label', T('retry'));
    } else if (item.status === 'cancelled') {
      item.node.meta.textContent = label + ' · ' + T('cancelled');
    } else {
      item.node.meta.textContent = label + ' · ' + T('waiting');
    }
  }

  function cancelItem(item) {
    item.status = 'cancelled';
    if (item.xhr) { try { item.xhr.abort(); } catch (e) {} item.xhr = null; }
    if (item.id) ajax('DELETE', '/api/upload/' + item.id, null, function () {});
    paint(item);
    state.running = false;
    pump();
  }

  function failItem(item, err) {
    item.status = 'failed';
    item.err = err && err.code === 0 ? T('networkError') : (err && err.code ? T('serverError', { code: err.code }) : String(err));
    paint(item);
    state.running = false;
    pump();
  }

  function pump() {
    if (state.running) return;
    var next = null;
    for (var i = 0; i < state.queue.length; i++) {
      if (state.queue[i].status === 'waiting') { next = state.queue[i]; break; }
    }
    if (!next) return;
    state.running = true;
    beginUpload(next);
  }

  function beginUpload(item) {
    item.status = 'sending';
    item.t0 = item.lastT = Date.now();
    item.lastBytes = 0;
    paint(item);
    postJSON('/api/upload/init', {
      name: item.name, rel: item.rel, size: item.size, lastModified: item.file.lastModified || 0
    }, function (err, res) {
      if (err) return failItem(item, err);
      item.id = res.id;
      item.sent = res.offset || 0;
      item.lastBytes = item.sent;
      if (item.sent > 0) toast(T('resuming', { name: item.name }));
      paint(item);
      sendChunk(item);
    });
  }

  function sendChunk(item) {
    if (item.status !== 'sending') return;
    if (item.sent >= item.size) return finishUpload(item);
    var start = item.sent;
    var end = Math.min(start + CHUNK, item.size);
    var blob = item.file.slice ? item.file.slice(start, end) : item.file;
    var xhr = new XMLHttpRequest();
    item.xhr = xhr;
    xhr.open('PUT', '/api/upload/' + item.id + '?offset=' + start, true);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = function (e) {
      if (!e.lengthComputable) return;
      var now = Date.now();
      var done = start + e.loaded;
      if (now - item.lastT > 400) {
        var inst = ((done - item.lastBytes) * 1000) / (now - item.lastT);
        item.rate = item.rate ? item.rate * 0.6 + inst * 0.4 : inst;
        item.lastT = now;
        item.lastBytes = done;
      }
      item.sent = done;
      paint(item);
    };
    xhr.onload = function () {
      item.xhr = null;
      if (xhr.status === 200) {
        item.sent = end;
        paint(item);
        sendChunk(item);
      } else if (xhr.status === 409) {
        var j = null;
        try { j = JSON.parse(xhr.responseText); } catch (e) {}
        item.sent = (j && j.received) || 0;
        sendChunk(item);
      } else {
        failItem(item, { code: xhr.status });
      }
    };
    xhr.onerror = function () { item.xhr = null; failItem(item, { code: 0 }); };
    xhr.send(blob);
  }

  function finishUpload(item) {
    item.rate = 0;
    paint(item);
    postJSON('/api/upload/' + item.id + '/done', {}, function (err, res) {
      state.running = false;
      if (err) return failItem(item, err);
      item.status = 'done';
      item.sha = res && res.sha256;
      item.id = null;
      paint(item);
      loadInbox();
      loadInfo();
      pump();
    });
  }

  /* ------------------------------------------------------------------ lists */

  function fileIcon() {
    return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<path d="M6 3h7l5 5v13H6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
      '<path d="M13 3v5h5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  }

  function goIcon() {
    return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' +
      '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function renderList(container, empty, files, kind) {
    container.innerHTML = '';
    if (!files || !files.length) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    for (var i = 0; i < files.length; i++) {
      (function (f) {
        var a = el('a', 'item');
        a.href = fileURL(kind, f.rel);
        a.setAttribute('download', f.name);
        var ic = el('span', 'item-icon');
        ic.innerHTML = fileIcon();
        var body = el('span', 'item-body');
        var nm = el('div', 'item-name', f.rel);
        var sub = el('div', 'item-sub', fmtBytes(f.size) + ' · ' + new Date(f.mtime).toLocaleString());
        body.appendChild(nm);
        body.appendChild(sub);
        var go = el('span', 'item-go');
        go.innerHTML = goIcon();
        a.appendChild(ic);
        a.appendChild(body);
        a.appendChild(go);
        on(a, 'click', function (ev) {
          if (window.showSaveFilePicker) {
            if (ev && ev.preventDefault) ev.preventDefault();
            streamSave(a.href, f.name);
          }
        });
        container.appendChild(a);
      })(files[i]);
    }
  }

  function loadShare() {
    getJSON('/api/share', function (err, data) {
      var files = (!err && data && data.files) || [];
      renderList($('shareList'), $('shareEmpty'), files, 'share');
      // The count is drawn by the direction that shows this list, from the same response. There is no
      // #shareCount in the page: the element went with the two-pane layout the three directions replaced,
      // and this line kept writing to it - which is what threw "Cannot set properties of null (setting
      // 'textContent')" at ferry.js:1312 on every boot, on the phone as well as on the desktop, since the
      // directions landed. Removing the write is the fix; guarding it would have left a page calling an
      // element it does not have and hiding the fact.
      var pick = $('btnSharePick');
      if (pick) pick.hidden = !(window.FerryNative && window.FerryNative.pickShare);
    });
  }

  function loadInbox() {
    getJSON('/api/inbox', function (err, data) {
      var files = (!err && data && data.files) || [];
      // the picked screen draws this list from the state, so the state is where the answer goes:
      // one read, one place, both screens fed from it
      state.inbox = files;
      renderList($('inboxList'), $('inboxEmpty'), files, 'inbox');
      // Same as #shareCount above: no such element exists, and the direction draws its own count.
    });
  }

  /* Stream a download to disk when the browser can, so a 2 GB file is written as it arrives
   * instead of being held in memory. Old browsers get the plain link, which their own download
   * manager streams anyway. */
  function streamSave(url, name) {
    var row = el('div', 'row');
    var nm = el('div', 'row-name', T('saving') + ' · ' + name);
    var meta = el('div', 'row-meta', '');
    var track = el('div', 'bar-track');
    var fill = el('div', 'bar-fill');
    track.appendChild(fill);
    row.appendChild(nm);
    row.appendChild(meta);
    row.appendChild(track);
    $('queue').appendChild(row);
    $('queueEmpty').hidden = true;

    window.showSaveFilePicker({ suggestedName: name }).then(function (handle) {
      return handle.createWritable();
    }).then(function (writable) {
      return fetch(url).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var total = parseInt(res.headers.get('content-length') || '0', 10);
        var got = 0;
        var t0 = Date.now();
        var reader = res.body.getReader();
        function step() {
          return reader.read().then(function (r) {
            if (r.done) return writable.close();
            got += r.value.byteLength;
            fill.style.width = (total ? Math.min(100, (got / total) * 100) : 0).toFixed(2) + '%';
            var rate = got / Math.max(0.001, (Date.now() - t0) / 1000);
            meta.textContent = fmtBytes(got) + (total ? ' / ' + fmtBytes(total) : '') +
              ' · ' + T('rate', { rate: fmtBytes(rate) });
            return writable.write(r.value).then(step);
          });
        }
        return step();
      });
    }).then(function () {
      row.className = 'row is-done';
      fill.style.width = '100%';
      meta.textContent = T('saved', { name: name });
      toast(T('saved', { name: name }));
    }).catch(function (e) {
      if (e && e.name === 'AbortError') { row.parentNode && row.parentNode.removeChild(row); return; }
      row.className = 'row is-failed';
      meta.textContent = String(e && e.message || e);
    });
  }

  /* ------------------------------------------------------------------ folders */

  function walkEntry(entry, path, out, done) {
    if (!entry) return done();
    if (entry.isFile) {
      entry.file(function (f) {
        f.relPath = path ? path + '/' + f.name : f.name;
        out.push(f);
        done();
      }, function () { done(); });
    } else if (entry.isDirectory) {
      var reader = entry.createReader();
      var all = [];
      function readBatch() {
        reader.readEntries(function (batch) {
          if (!batch || !batch.length) {
            var i = 0;
            (function next() {
              if (i >= all.length) return done();
              var e2 = all[i++];
              walkEntry(e2, path ? path + '/' + entry.name : entry.name, out, next);
            })();
            return;
          }
          for (var k = 0; k < batch.length; k++) all.push(batch[k]);
          readBatch();
        }, function () { done(); });
      }
      readBatch();
    } else {
      done();
    }
  }

  function collectFromDrop(dt, cb) {
    var out = [];
    var items = dt.items;
    if (items && items.length && items[0].webkitGetAsEntry) {
      var entries = [];
      for (var i = 0; i < items.length; i++) {
        var e = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry();
        if (e) entries.push(e);
      }
      if (entries.length) {
        var idx = 0;
        (function next() {
          if (idx >= entries.length) return cb(out);
          var e = entries[idx++];
          var base = e.isDirectory ? '' : '';
          walkEntry(e, base, out, next);
        })();
        return;
      }
    }
    var files = dt.files;
    for (var j = 0; j < (files ? files.length : 0); j++) out.push(files[j]);
    cb(out);
  }

  /* ------------------------------------------------------------------ boot */

  function wire() {
    on($('btnTheme'), 'click', cycleMode);
    on($('btnLang'), 'click', openLangSheet);
    on($('btnPerm'), 'click', openPermSheet);
  on($('btnSettings'), 'click', openSettingsSheet);
    on($('sheetClose'), 'click', closeSheet);
    on($('sheetBg'), 'click', closeSheet);
    on($('btnQr'), 'click', showQRSheet);
    on($('btnCopy'), 'click', function () {
      var txt = ($('addr').textContent || '').trim();
      if (!txt || txt === T('noAddress')) return;
      var done = function () { toast(T('copied')); };
      var bad = function () { toast(T('copyFailed')); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, bad);
      } else {
        try {
          var ta = document.createElement('textarea');
          ta.value = txt;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          done();
        } catch (e) { bad(); }
      }
    });
    // 04's shell: the three segments
    on($('seg-sending'), 'click', function () { showPane('sending'); });
    on($('seg-done'), 'click', function () { showPane('done'); });
    on($('seg-devices'), 'click', function () { showPane('devices'); });
    /* In the app there is no file input to open: a WebView with no chooser handler swallows the
     * click and nothing happens at all - which is exactly what a person reads as "the permissions
     * are not there", because nothing is asked and nothing opens. On the phone the picker is the
     * app's own, through the bridge; in a browser it is the input, as before. */
    function nativePick(which) {
      try {
        if (window.FerryNative && window.FerryNative.note) window.FerryNative.note("asking for the " + which + " picker");
      } catch (err) {}
      try {
        if (window.FerryNative && window.FerryNative.pickShare) {
          if (which === 'folder' && window.FerryNative.pickFolder) window.FerryNative.pickFolder();
          else window.FerryNative.pickShare();
          return true;
        }
      } catch (err) {}
      return false;
    }

    on($('btnFiles'), 'click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); if (nativePick('files')) return; $('inFiles').click(); });
    on($('btnFolder'), 'click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); if (nativePick('folder')) return; $('inFolder').click(); });
    on($('inFiles'), 'change', function () { addFiles(this.files); this.value = ''; });
    on($('inFolder'), 'change', function () { addFiles(this.files); this.value = ''; });
    on($('btnShareRefresh'), 'click', loadShare);
    on($('btnInRefresh'), 'click', loadInbox);

    var drop = $('drop');
    on(drop, 'click', function (e) {
      if (e && (e.target === $('btnFiles') || e.target === $('btnFolder'))) return;
      if (nativePick('files')) return;
      $('inFiles').click();
    });
    on(drop, 'keydown', function (e) {
      var k = e.key || e.keyCode;
      if (k === 'Enter' || k === ' ' || k === 13 || k === 32) { if (nativePick('files')) return; $('inFiles').click(); }
    });
    on(drop, 'dragenter', function (e) { e.preventDefault(); drop.className = 'drop is-over'; });
    on(drop, 'dragover', function (e) { e.preventDefault(); drop.className = 'drop is-over'; });
    on(drop, 'dragleave', function (e) { e.preventDefault(); drop.className = 'drop'; });
    on(drop, 'drop', function (e) {
      e.preventDefault();
      drop.className = 'drop';
      if (!e.dataTransfer) return;
      collectFromDrop(e.dataTransfer, addFiles);
    });
    on(window, 'dragover', function (e) { e.preventDefault(); });
    on(window, 'drop', function (e) {
      if (e.target === drop || (drop.contains && drop.contains(e.target))) return;
      e.preventDefault();
      if (!e.dataTransfer) return;
      collectFromDrop(e.dataTransfer, addFiles);
    });

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: light)');
      var onMQ = function () { if (currentMode() === 'system') applyMode('system'); };
      if (mq.addEventListener) mq.addEventListener('change', onMQ);
      else if (mq.addListener) mq.addListener(onMQ);
    }
  }

  function ready() {
    // The opening screen leaves when the chrome is actually on screen, not on a timer: the app
    // sets this after its own render, and the cover waits four frames on top of that.
    var splash = $('splash');
    if (!splash) return;
    var frames = 0;
    function tick() {
      frames++;
      if (frames < 4) return requestAnimationFrame(tick);
      splash.className = 'is-gone';
      setTimeout(function () {
        if (splash.parentNode) splash.parentNode.removeChild(splash);
      }, 500);
    }
    requestAnimationFrame(tick);
  }

  /* A candidate look, when the address asks for one: ?style=07. With no style the page is exactly
   * what it was - this is a way to photograph options, not a theme system. */
  function applyCandidateStyle() {
    try {
      var q = String(location.search || '');
      var m = /[?&]style=([A-Za-z0-9_-]+)/.exec(q);
      if (m) document.documentElement.setAttribute('data-style', m[1]);
      // the same address can ask for a mode and a language, so a frame of a candidate screen can be
      // taken in both themes and both directions without anyone tapping through the app
      var mo = /[?&]mode=(light|dark)/.exec(q);
      if (mo) applyMode(mo[1]);
      var lg = /[?&]lang=([A-Za-z-]+)/.exec(q);
      if (lg) setLang(lg[1], function () {});
    } catch (e) {}
  }

  function boot() {
    hideChrome();
    // the three directions are the app's screens now: they take the space the 03+04 page used
    try {
      if (window.FerrySoft || window.FerryDirs || window.FerryPhases || window.FerryMix) {
        var main = $('mainArea'); if (main) main.hidden = true;
        window.FerryApp = {
          state: state, T: T, fmtBytes: fmtBytes, drawQR: drawQR, openSheet: openSheet,
          showPane: showPane, getJSON: getJSON, toast: toast, reportRects: reportRects,
          hideToast: hideToast
        };
        if (window.FerrySoft) window.FerrySoft.mount();
        if (window.FerryMix) window.FerryMix.mount();
        if (window.FerryPhases) window.FerryPhases.mount();
        if (window.FerryDirs) window.FerryDirs.mount();
        applyScreen();
      }
    } catch (e) {}
    applyCandidateStyle();
    // In the desktop window the traffic lights are at the top left, so the product's own name
    // moves to the other side of the page bar. Placement only: nothing is removed or restyled.
    try {
      var inShell = location.search.indexOf('shell=1') > -1;
      if (!inShell && window.FerryNative && window.FerryNative.platform && window.FerryNative.platform() === 'desktop') inShell = true;
      if (inShell) document.documentElement.className += ' in-shell';
    } catch (e) {}
    wire();
    var saved = 'en';
    try { saved = localStorage.getItem('ferry.lang') || 'en'; } catch (e) {}
    state.lang = saved;
    getJSON('i18n/index.json', function (err, idx) {
      state.langs = (!err && idx && idx.languages) || [{ code: 'en', native: 'English', english: 'English' }];
      setLang(saved, function () {
        loadInfo(function () {
          loadShare();
          loadInbox();
          loadTransfers();
          // the log is the only thing that can make a device or a finished transfer appear, so it is
          // re-read on a slow tick rather than only when this page happens to finish a transfer
          setInterval(function () { if (!document.hidden) loadTransfers(); }, 5000);
          loadPresent();
          setInterval(function () { if (!document.hidden) loadPresent(); }, 4000);
          state.ready = true;
          ready();
          // the gate presses the header before it opens anything, so the page says where its
          // controls are as soon as it has drawn them, and again once the layout has settled
          reportRects();
          setTimeout(reportRects, 1500);
          // a candidate home, when the address asks for one; the app's own screen is untouched otherwise
          try { if (window.FerryHomes && window.FerryHomes.run({ drawQR: drawQR })) { setTimeout(reportRects, 400); } } catch (e) {}
          // it checks on its own, quietly, so the row already knows the answer when he opens it
          setTimeout(function () { if (upd.state === 'idle') checkUpdate(); }, 4000);
        });
      });
    });
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(boot, 0);
  else on(document, 'DOMContentLoaded', boot);
})();
