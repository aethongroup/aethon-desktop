/* FERRY by DATUM - candidate HOME screens.
 *
 * Three structures, three answers to "what is this app for", each built only from what the engine can
 * actually tell the page:
 *
 *   A  send first      the thing you came to do is the biggest object on the screen, with the devices
 *                      this phone has actually seen and the last transfer under it so it is never empty
 *   B  devices first   the phones and computers that have connected, each a place with its own record,
 *                      and sending as an action on a device rather than a mode chosen at the top
 *   C  record first    what arrived and what left, newest first, because the question people open a
 *                      share app with is usually "did it arrive"; sending is the button you press there
 *
 * Every row comes from /api/transfers, /api/inbox, /api/share or /api/info. There is no demo data and
 * no placeholder: a list with nothing in it says so in one line, and nothing is drawn that the app
 * cannot back. Nothing here runs unless the address asks for a home, so the app's own screen is
 * untouched.
 */
(function (root) {
  'use strict';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }
  function ago(ms) {
    var s = Math.max(1, Math.round((Date.now() - ms) / 1000));
    if (s < 60) return s + 's';
    if (s < 3600) return Math.round(s / 60) + 'm';
    if (s < 86400) return Math.round(s / 3600) + 'h';
    return Math.round(s / 86400) + 'd';
  }
  function addrOf(st) {
    var a = (st.info && st.info.addresses) || [];
    return (a[0] && a[0].url) || '';
  }
  /* Devices are not stored anywhere: they fall out of the "from" field of the transfer log, which is
   * the only place the app ever learns that another machine exists. An empty list means nothing has
   * connected yet, and the screen says that rather than inventing a device. */
  function devicesOf(st) {
    var by = {};
    (st.transfers || []).forEach(function (t) {
      var f = String(t.from || '');
      if (!f || f === '127.0.0.1') return;          // the gate's own forward is not a device
      var d = by[f] || (by[f] = { address: f, last: 0, count: 0, in: 0, out: 0 });
      d.count++;
      if (t.at > d.last) d.last = t.at;
      if (t.kind === 'in') d.in++; else d.out++;
    });
    var out = [];
    for (var k in by) if (by.hasOwnProperty(k)) out.push(by[k]);
    out.sort(function (a, b) { return b.last - a.last; });
    return out;
  }
  function transferRow(t) {
    var row = el('div', 'hm-row');
    var dir = el('span', 'hm-dir ' + (t.kind === 'in' ? 'is-in' : 'is-out'), t.kind === 'in' ? '\u2193' : '\u2191');
    row.appendChild(dir);
    var box = el('div', 'hm-grow');
    box.appendChild(el('div', 'hm-name', t.name));
    var bits = [fmtBytes(t.size)];
    if (t.from && t.from !== '127.0.0.1') bits.push(t.kind === 'in' ? 'from ' + t.from : 'to ' + t.from);
    bits.push(ago(t.at) + ' ago');
    if (t.sha256) bits.push('sha256 ' + String(t.sha256).slice(0, 8));
    box.appendChild(el('div', 'hm-meta', bits.join(' \u00b7 ')));
    row.appendChild(box);
    return row;
  }
  function emptyRow(text) { return el('div', 'hm-empty', text); }
  function card(title) {
    var c = el('div', 'hm-card');
    if (title) c.appendChild(el('h3', 'hm-h', title));
    return c;
  }
  /* The page's own file pickers are the real ones - the same inputs the app's Send tab uses. A
   * candidate home presses those buttons rather than opening its own, so there is one picker in the
   * product and not two that can drift. */
  function press(id) {
    try { var n = document.getElementById(id); if (n) n.click(); } catch (e) {}
  }
  function sendButtons(primaryLabel) {
    var wrap = el('div', 'hm-actions');
    var b = el('button', 'hm-btn', primaryLabel || 'Choose files');
    b.addEventListener('click', function () { press('btnFiles'); });
    wrap.appendChild(b);
    var f = el('button', 'hm-btn ghost', 'Choose folder');
    f.addEventListener('click', function () { press('btnFolder'); });
    wrap.appendChild(f);
    return wrap;
  }
  function copyAddress(addr) {
    try {
      if (navigator.clipboard && addr) navigator.clipboard.writeText(addr);
    } catch (e) {}
  }

  /* A - send first */
  function renderA(host, st, api) {
    var wrap = el('div', 'hm hmA');
    var addr = addrOf(st);

    var send = el('section', 'hm-hero');
    send.appendChild(el('div', 'hm-hero-h', 'Send something'));
    send.appendChild(el('div', 'hm-hero-sub', 'Pick files or a folder. They wait here, ready for the other device.'));
    send.appendChild(sendButtons());
    wrap.appendChild(send);

    var dev = card('Devices this phone has seen');
    var devices = devicesOf(st);
    if (!devices.length) dev.appendChild(emptyRow('None yet. Open ' + (addr || 'the address') + ' on the other device.'));
    devices.slice(0, 4).forEach(function (d) {
      var row = el('div', 'hm-row');
      row.appendChild(el('span', 'hm-dot'));
      var box = el('div', 'hm-grow');
      box.appendChild(el('div', 'hm-name', d.address));
      box.appendChild(el('div', 'hm-meta', d.in + ' in \u00b7 ' + d.out + ' out \u00b7 ' + ago(d.last) + ' ago'));
      row.appendChild(box);
      dev.appendChild(row);
    });
    wrap.appendChild(dev);

    var last = card('Last transfer');
    var t = (st.transfers || [])[0];
    if (t) last.appendChild(transferRow(t)); else last.appendChild(emptyRow('Nothing has moved yet.'));
    wrap.appendChild(last);

    var pair = el('div', 'hm-foot');
    pair.appendChild(el('span', 'hm-mono', addr || 'no address'));
    var cp = el('button', 'hm-btn ghost', 'Copy address');
    cp.addEventListener('click', function () { copyAddress(addr); });
    pair.appendChild(cp);
    wrap.appendChild(pair);
    host.appendChild(wrap);
  }

  /* B - devices first */
  function renderB(host, st, api) {
    var wrap = el('div', 'hm hmB');
    var devices = devicesOf(st);
    var head = el('div', 'hm-head');
    head.appendChild(el('div', 'hm-hero-h', 'Around you'));
    head.appendChild(el('div', 'hm-hero-sub', devices.length
      ? devices.length + ' device' + (devices.length === 1 ? '' : 's') + ' has connected to this phone'
      : 'No device has connected yet'));
    wrap.appendChild(head);

    if (!devices.length) {
      var first = card('');
      first.appendChild(el('div', 'hm-empty', 'Open ' + (addrOf(st) || 'the address') + ' on the other device and it appears here.'));
      first.appendChild(sendButtons('Choose files to offer'));
      wrap.appendChild(first);
    } else {
      devices.forEach(function (d) {
        var c = el('section', 'hm-dev');
        var top = el('div', 'hm-dev-top');
        top.appendChild(el('span', 'hm-dot'));
        top.appendChild(el('div', 'hm-name hm-grow', d.address));
        c.appendChild(top);
        c.appendChild(el('div', 'hm-meta', d.in + ' received \u00b7 ' + d.out + ' sent \u00b7 last ' + ago(d.last) + ' ago'));
        var acts = el('div', 'hm-actions');
        var see = el('button', 'hm-btn ghost', 'What moved');
        see.addEventListener('click', function () {
          var mine = (st.transfers || []).filter(function (t) { return t.from === d.address; });
          alert ? null : null;
          var box = c.querySelector('.hm-dev-list');
          box.innerHTML = '';
          if (!mine.length) box.appendChild(emptyRow('Nothing with this device yet.'));
          mine.slice(0, 6).forEach(function (t) { box.appendChild(transferRow(t)); });
        });
        acts.appendChild(see);
        var sendTo = el('button', 'hm-btn', 'Send to it');
        sendTo.addEventListener('click', function () { press('btnFiles'); });
        acts.appendChild(sendTo);
        c.appendChild(acts);
        c.appendChild(el('div', 'hm-dev-list', ''));
        wrap.appendChild(c);
      });
    }

    var mine = card('On this device');
    var files = (st.share || []).slice(0, 3);
    if (!files.length) mine.appendChild(emptyRow('Nothing offered right now.'));
    files.forEach(function (f) {
      var row = el('div', 'hm-row');
      row.appendChild(el('div', 'hm-name hm-grow', f.name || f.rel));
      row.appendChild(el('span', 'hm-meta', fmtBytes(f.size)));
      mine.appendChild(row);
    });
    wrap.appendChild(mine);
    host.appendChild(wrap);
  }

  /* C - record first */
  function renderC(host, st, api) {
    var wrap = el('div', 'hm hmC');
    var head = el('div', 'hm-head hm-head-row');
    var titles = el('div', 'hm-grow');
    titles.appendChild(el('div', 'hm-hero-h', 'What moved'));
    titles.appendChild(el('div', 'hm-hero-sub', addrOf(st) || 'no address'));
    head.appendChild(titles);
    var b = el('button', 'hm-btn', 'Send');
    b.addEventListener('click', function () { press('btnFiles'); });
    head.appendChild(b);
    wrap.appendChild(head);

    var list = card('');
    var transfers = st.transfers || [];
    if (!transfers.length) {
      list.appendChild(emptyRow('Nothing has arrived or left yet.'));
      list.appendChild(sendButtons('Send the first file'));
    } else {
      transfers.slice(0, 12).forEach(function (t) { list.appendChild(transferRow(t)); });
    }
    wrap.appendChild(list);

    var recv = card('Received, on this device');
    var inbox = st.inbox || [];
    if (!inbox.length) recv.appendChild(emptyRow('Nothing received yet.'));
    inbox.slice(0, 4).forEach(function (f) {
      var row = el('div', 'hm-row');
      row.appendChild(el('div', 'hm-name hm-grow', f.name || f.rel));
      row.appendChild(el('span', 'hm-meta', fmtBytes(f.size)));
      recv.appendChild(row);
    });
    wrap.appendChild(recv);
    host.appendChild(wrap);
  }

  var HOMES = { A: renderA, B: renderB, C: renderC };

  function load(done) {
    var out = { info: null, transfers: [], inbox: [], share: [] };
    var want = 4, got = 0;
    function step() { if (++got === want) done(out); }
    function grab(url, key, arr) {
      fetch(url).then(function (r) { return r.json(); }).then(function (j) {
        if (arr) out[key] = (j && j.files) || [];
        else if (key === 'transfers') out.transfers = ((j && j.transfers) || []).slice().sort(function (a, b) { return b.at - a.at; });
        else out[key] = j;
        step();
      }).catch(step);
    }
    grab('/api/info', 'info', false);
    grab('/api/transfers', 'transfers', false);
    grab('/api/inbox', 'inbox', true);
    grab('/api/share', 'share', true);
  }

  function run(api) {
    var m = /[?&]home=([ABC])/.exec(String(location.search || ''));
    if (!m) return false;
    var host = document.getElementById('homeHost');
    var main = document.getElementById('mainArea');
    if (!host || !main) return false;
    main.hidden = true;
    host.hidden = false;
    load(function (st) {
      host.innerHTML = '';
      HOMES[m[1]](host, st, api || {});
      document.documentElement.setAttribute('data-home', m[1]);
      try {
        if (window.FerryNative && window.FerryNative.mark) {
          window.FerryNative.mark(JSON.stringify({
            home: m[1],
            transfers: (st.transfers || []).length,
            devices: devicesOf(st).length,
            style: document.documentElement.getAttribute('data-style') || ''
          }));
        }
      } catch (e) {}
    });
    return true;
  }

  root.FerryHomes = { run: run };
})(window);
