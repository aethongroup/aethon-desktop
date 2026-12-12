/* FERRY by DATUM - candidate HOME screens.
 *
 * Three structures rather than three skins, so they can be judged on what they put first:
 *   A  pair first: the address and its code ARE the screen until a device is known, then the same
 *      screen becomes a board of what is moving.
 *   B  the record: one chronological list of what has moved, in flight at the top, and the address
 *      demoted to a chip in the corner.
 *   C  workspace: the device panel on one side and the work on the other; on a phone the panel folds
 *      into a strip above the work.
 *
 * The page hands this file the same data it already loads. Nothing here runs unless the address asks
 * for a home, so the app's own screen is untouched. A home that needs a record the engine does not
 * keep says so in its own frame: see the note in each renderer.
 */
(function (root) {
  'use strict';

  var demoState = null;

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

  /* What a home is allowed to know today. The engine answers three questions - who am I, what is in
   * the inbox, what is being offered - and keeps no record of past transfers and no list of devices.
   * So a home that shows history or peers is showing what the page remembers, not what the product
   * stores; ?demo=1 fills that store with a plausible minute so the structure can be judged, and the
   * frame says so. */
  function loadState(done) {
    var out = { info: null, inbox: [], share: [], demo: false };
    var want = 3, got = 0;
    function step() { if (++got === want) done(out); }
    fetch('/api/info').then(function (r) { return r.json(); }).then(function (j) { out.info = j; step(); }).catch(step);
    fetch('/api/inbox').then(function (r) { return r.json(); }).then(function (j) { out.inbox = (j && j.files) || []; step(); }).catch(step);
    fetch('/api/share').then(function (r) { return r.json(); }).then(function (j) { out.share = (j && j.files) || []; step(); }).catch(step);
    if (/[?&]demo=1/.test(location.search)) {
      out.demo = true;
      var now = Date.now();
      out.live = [
        { name: 'IMG_2043.HEIC', size: 4.2 * 1048576, pct: 62, dir: 'in' },
        { name: 'design-review.mp4', size: 118 * 1048576, pct: 24, dir: 'out' }
      ];
      out.history = [
        { name: 'invoice-1180.pdf', size: 284 * 1024, at: now - 90 * 1000, dir: 'in' },
        { name: 'photos-trip.zip', size: 62 * 1048576, at: now - 8 * 60 * 1000, dir: 'in' },
        { name: 'notes.txt', size: 3 * 1024, at: now - 42 * 60 * 1000, dir: 'out' }
      ];
      out.peer = { address: '10.0.2.2', name: 'MacBook', seen: now - 40 * 1000 };
    }
  }

  function addressOf(st) {
    var a = (st.info && st.info.addresses) || [];
    return (a[0] && a[0].url) || '—';
  }

  function rowOf(it, opts) {
    var row = el('div', 'hm-row');
    var box = el('div', '', '');
    box.style.minWidth = '0';
    box.style.flex = '1';
    box.appendChild(el('div', 'hm-name', it.name));
    var meta = el('div', 'hm-meta', fmtBytes(it.size) + (opts && opts.note ? ' · ' + opts.note : ''));
    box.appendChild(meta);
    if (it.pct != null) {
      var bar = el('div', 'hm-bar');
      var fill = el('i');
      fill.style.width = it.pct + '%';
      bar.appendChild(fill);
      box.appendChild(bar);
    }
    row.appendChild(box);
    if (opts && opts.tag) row.appendChild(el('span', 'hm-tag', opts.tag));
    return row;
  }

  /* A - pair first, then a board */
  function renderA(host, st, api) {
    var wrap = el('div', 'hm hmA');
    var known = !!st.peer;
    if (!known) {
      var pair = el('div', 'hmA-pair');
      var qr = el('div', 'hmA-qr');
      pair.appendChild(qr);
      var side = el('div', '', '');
      side.appendChild(el('div', 'hmA-addr', addressOf(st)));
      side.appendChild(el('div', 'hmA-line', 'Open that address on the other device. Same network, nothing to install there.'));
      var acts = el('div', 'hmA-actions');
      var copy = el('button', 'hm-btn', 'Copy address');
      acts.appendChild(copy);
      acts.appendChild(el('button', 'hm-btn ghost', 'Show code'));
      side.appendChild(acts);
      pair.appendChild(side);
      wrap.appendChild(pair);
      if (api && api.drawQR) { try { api.drawQR(qr, addressOf(st), 128); } catch (e) {} }
    } else {
      var board = el('div', 'hmA-board');
      var peer = el('div', 'hmA-peer');
      peer.appendChild(el('span', 'hmA-dot'));
      peer.appendChild(el('span', '', st.peer.name + ' · ' + st.peer.address + ' · seen ' + ago(st.peer.seen) + ' ago'));
      peer.appendChild(el('span', 'hmA-chip', addressOf(st)));
      board.appendChild(peer);
      var live = el('div', 'hm-card');
      live.appendChild(el('h3', 'hm-h', 'Moving now'));
      (st.live || []).forEach(function (it) {
        live.appendChild(rowOf(it, { note: (it.dir === 'in' ? 'incoming' : 'sending') + ' · ' + it.pct + '%', tag: it.dir === 'in' ? 'IN' : 'OUT' }));
      });
      if (!(st.live || []).length) live.appendChild(el('div', 'hm-empty', 'Nothing moving.'));
      board.appendChild(live);
      var done = el('div', 'hm-card');
      done.appendChild(el('h3', 'hm-h', 'Just finished'));
      (st.history || []).slice(0, 3).forEach(function (it) {
        done.appendChild(rowOf(it, { note: ago(it.at) + ' ago' }));
      });
      if (!(st.history || []).length) done.appendChild(el('div', 'hm-empty', 'Nothing yet.'));
      board.appendChild(done);
      var send = el('div', 'hm-card hmC-drop');
      send.appendChild(el('b', '', 'Send something to ' + st.peer.name));
      send.appendChild(el('div', 'hm-meta', 'Drop it here, or choose files.'));
      var b = el('button', 'hm-btn', 'Choose files');
      send.appendChild(b);
      board.appendChild(send);
      wrap.appendChild(board);
    }
    host.appendChild(wrap);
  }

  /* B - the record */
  function renderB(host, st, api) {
    var wrap = el('div', 'hm hmB');
    var top = el('div', 'hmB-top');
    top.appendChild(el('span', 'hm-addr-mini', addressOf(st)));
    var copy = el('button', 'hm-btn ghost', 'Copy');
    top.appendChild(copy);
    top.appendChild(el('button', 'hm-btn hmB-fab', 'Send files'));
    wrap.appendChild(top);

    var live = el('div', 'hm-card hmB-live');
    live.appendChild(el('h3', 'hm-h', 'In flight'));
    (st.live || []).forEach(function (it) {
      live.appendChild(rowOf(it, { note: (it.dir === 'in' ? 'incoming' : 'sending') + ' · ' + it.pct + '%' }));
    });
    if (!(st.live || []).length) live.appendChild(el('div', 'hm-empty', 'Nothing in flight.'));
    wrap.appendChild(live);

    var groups = { in: 'Received', out: 'Sent' };
    ['in', 'out'].forEach(function (dir) {
      var card = el('div', 'hm-card hmB-group');
      card.appendChild(el('h3', 'hm-h', groups[dir]));
      var items = (st.history || []).filter(function (x) { return x.dir === dir; });
      items.forEach(function (it) { card.appendChild(rowOf(it, { note: ago(it.at) + ' ago' })); });
      var inbox = dir === 'in' ? (st.inbox || []) : [];
      inbox.slice(0, 4).forEach(function (f) {
        card.appendChild(rowOf({ name: f.name || f.rel, size: f.size }, { note: 'on this device' }));
      });
      if (!items.length && !inbox.length) card.appendChild(el('div', 'hm-empty', 'Nothing here yet.'));
      wrap.appendChild(card);
    });
    host.appendChild(wrap);
  }

  /* C - workspace */
  function renderC(host, st, api) {
    var wrap = el('div', 'hm hmC');
    var side = el('div', 'hmC-side');
    var dev = el('div', 'hm-card');
    dev.appendChild(el('h3', 'hm-h', 'This device'));
    dev.appendChild(el('div', 'hm-name', addressOf(st)));
    dev.appendChild(el('div', 'hm-meta', (st.info && st.info.device) || '—'));
    var qr = el('div', 'hmA-qr');
    qr.style.marginTop = '10px';
    dev.appendChild(qr);
    if (api && api.drawQR) { try { api.drawQR(qr, addressOf(st), 120); } catch (e) {} }
    side.appendChild(dev);
    if (st.peer) {
      var peers = el('div', 'hm-card');
      peers.appendChild(el('h3', 'hm-h', 'Known devices'));
      var pr = el('div', 'hm-row');
      pr.appendChild(el('span', 'hmA-dot'));
      var b2 = el('div', '', '');
      b2.style.flex = '1';
      b2.appendChild(el('div', 'hm-name', st.peer.name));
      b2.appendChild(el('div', 'hm-meta', st.peer.address + ' · seen ' + ago(st.peer.seen) + ' ago'));
      pr.appendChild(b2);
      peers.appendChild(pr);
      side.appendChild(peers);
    }
    wrap.appendChild(side);

    var work = el('div', 'hmC-side');
    var drop = el('div', 'hmC-drop');
    drop.appendChild(el('b', '', 'Drop files here'));
    drop.appendChild(el('div', 'hm-meta', 'or choose them from this device · folders work too'));
    var btns = el('div', 'hmA-actions');
    btns.appendChild(el('button', 'hm-btn', 'Choose files'));
    btns.appendChild(el('button', 'hm-btn ghost', 'Choose folder'));
    drop.appendChild(btns);
    work.appendChild(drop);

    var tabs = el('div', 'hmC-tabs');
    ['Queue', 'Received'].forEach(function (name, i) {
      var t = el('button', 'hmC-tab' + (i === 0 ? ' is-on' : ''), name);
      tabs.appendChild(t);
    });
    work.appendChild(tabs);

    var list = el('div', 'hm-card');
    (st.live || []).forEach(function (it) {
      list.appendChild(rowOf(it, { note: (it.dir === 'in' ? 'incoming' : 'sending') + ' · ' + it.pct + '%' }));
    });
    (st.inbox || []).slice(0, 3).forEach(function (f) {
      list.appendChild(rowOf({ name: f.name || f.rel, size: f.size }, { note: 'received', tag: 'ON DEVICE' }));
    });
    if (!(st.live || []).length && !(st.inbox || []).length) list.appendChild(el('div', 'hm-empty', 'Nothing in the queue yet.'));
    work.appendChild(list);
    wrap.appendChild(work);
    host.appendChild(wrap);
  }

  var HOMES = { A: renderA, B: renderB, C: renderC };

  function run(api) {
    var m = /[?&]home=([ABC])/.exec(String(location.search || ''));
    if (!m) return false;
    var host = document.getElementById('homeHost');
    var main = document.getElementById('mainArea');
    if (!host || !main) return false;
    main.hidden = true;
    host.hidden = false;
    host.innerHTML = '';
    loadState(function (st) {
      host.innerHTML = '';
      HOMES[m[1]](host, st, api || {});
      document.documentElement.setAttribute('data-home', m[1]);
      // the frames have to be attributable: the page says which home it drew and whether the content
      // it is showing is a demo, because the engine keeps no history and no device list today
      try {
        if (window.FerryNative && window.FerryNative.mark) {
          window.FerryNative.mark(JSON.stringify({ home: m[1], demo: !!st.demo, style: document.documentElement.getAttribute('data-style') || '' }));
        }
      } catch (e) {}
    });
    return true;
  }

  root.FerryHomes = { run: run };
})(window);
