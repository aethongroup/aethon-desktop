/* Full hadith corpus: 36,390 narrations, seven collections, loaded on demand.
   Arabic only. Every grade line prints every grader with the name attached; no summary verdict.
   Sahihayn carry no per-hadith grade: their standing is stated once, as the book's, not as ours. */
/* --- gzip inflate fallback, for WebViews with no DecompressionStream (Chrome < 80) --- */
var MK_INFLATE = (function () {
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258],
    LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0],
    DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577],
    DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13],
    CLORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  function Tree(n) { this.count = new Uint16Array(16); this.sym = new Uint16Array(n); }

  function build(t, lens, off, n) {
    var i, len, left, o = new Uint16Array(16);
    for (i = 0; i < 16; i++) t.count[i] = 0;
    for (i = 0; i < n; i++) t.count[lens[off + i]]++;
    left = 1;
    for (len = 1; len <= 15; len++) { left <<= 1; left -= t.count[len]; if (left < 0) throw new Error('bad code lengths'); }
    o[1] = 0;
    for (len = 1; len < 15; len++) o[len + 1] = o[len] + t.count[len];
    for (i = 0; i < n; i++) { len = lens[off + i]; if (len) t.sym[o[len]++] = i; }
  }

  function bits(st, need) {
    var val = st.b;
    while (st.c < need) {
      if (st.p >= st.d.length) throw new Error('unexpected end of stream');
      val |= st.d[st.p++] << st.c;
      st.c += 8;
    }
    st.b = val >>> need;
    st.c -= need;
    return val & ((1 << need) - 1);
  }

  function decode(st, t) {
    var code = 0, first = 0, index = 0, len, count;
    for (len = 1; len <= 15; len++) {
      code |= bits(st, 1);
      count = t.count[len];
      if (code - count < first) return t.sym[index + (code - first)];
      index += count; first += count; first <<= 1; code <<= 1;
    }
    throw new Error('bad symbol');
  }

  function Out(size) { this.a = new Uint8Array(size > 1024 ? size : 1024); this.n = 0; }
  Out.prototype.need = function (k) {
    if (this.n + k <= this.a.length) return;
    var cap = this.a.length;
    while (cap < this.n + k) cap <<= 1;
    var b = new Uint8Array(cap); b.set(this.a.subarray(0, this.n)); this.a = b;
  };
  Out.prototype.push = function (v) { this.need(1); this.a[this.n++] = v; };
  Out.prototype.copy = function (dist, len) {
    var from = this.n - dist;
    if (from < 0) throw new Error('distance too far');
    this.need(len);
    for (var i = 0; i < len; i++) this.a[this.n++] = this.a[from + i];
  };
  Out.prototype.bytes = function () { return this.a.subarray(0, this.n); };

  function codes(st, out, lencode, distcode) {
    var sym, len, dist;
    for (;;) {
      sym = decode(st, lencode);
      if (sym < 256) out.push(sym);
      else if (sym === 256) return;
      else {
        sym -= 257;
        if (sym >= 29) throw new Error('bad length code');
        len = LB[sym] + bits(st, LE[sym]);
        sym = decode(st, distcode);
        if (sym >= 30) throw new Error('bad distance code');
        dist = DB[sym] + bits(st, DE[sym]);
        out.copy(dist, len);
      }
    }
  }

  function stored(st, out) {
    var n;
    st.b = 0; st.c = 0;
    if (st.p + 4 > st.d.length) throw new Error('unexpected end of stream');
    n = st.d[st.p] | (st.d[st.p + 1] << 8);
    st.p += 4;
    if (st.p + n > st.d.length) throw new Error('unexpected end of stream');
    out.need(n);
    for (var i = 0; i < n; i++) out.a[out.n++] = st.d[st.p++];
  }

  function dynamic(st, out) {
    var nlen = bits(st, 5) + 257, ndist = bits(st, 5) + 1, ncode = bits(st, 4) + 4,
      cl = new Uint8Array(19), lens = new Uint8Array(nlen + ndist), i, sym, len, index = 0, lencode;
    for (i = 0; i < ncode; i++) cl[CLORDER[i]] = bits(st, 3);
    lencode = new Tree(19);
    build(lencode, cl, 0, 19);
    while (index < nlen + ndist) {
      sym = decode(st, lencode);
      if (sym < 16) { lens[index++] = sym; continue; }
      len = 0;
      if (sym === 16) { if (index === 0) throw new Error('repeat with no first'); len = lens[index - 1]; sym = 3 + bits(st, 2); }
      else if (sym === 17) sym = 3 + bits(st, 3);
      else sym = 11 + bits(st, 7);
      while (sym--) { if (index >= nlen + ndist) throw new Error('too many lengths'); lens[index++] = len; }
    }
    var lit = new Tree(nlen), dist = new Tree(ndist);
    build(lit, lens, 0, nlen);
    build(dist, lens, nlen, ndist);
    codes(st, out, lit, dist);
  }

  var FIXL = new Tree(288), FIXD = new Tree(30), fixDone = false;
  function fixed() {
    if (fixDone) return;
    var i, l = new Uint8Array(288);
    for (i = 0; i < 144; i++) l[i] = 8;
    for (i = 144; i < 256; i++) l[i] = 9;
    for (i = 256; i < 280; i++) l[i] = 7;
    for (i = 280; i < 288; i++) l[i] = 8;
    build(FIXL, l, 0, 288);
    for (i = 0; i < 30; i++) l[i] = 5;
    build(FIXD, l, 0, 30);
    fixDone = true;
  }

  function raw(d) {
    var st = { d: d, p: 0, b: 0, c: 0 }, out = new Out(d.length * 4), last, type;
    do {
      last = bits(st, 1);
      type = bits(st, 2);
      if (type === 0) stored(st, out);
      else if (type === 1) { fixed(); codes(st, out, FIXL, FIXD); }
      else if (type === 2) dynamic(st, out);
      else throw new Error('bad block type');
    } while (!last);
    return out.bytes();
  }

  function gunzip(d) {
    if (d.length < 18) throw new Error('too short for gzip');
    if (d[0] !== 0x1f || d[1] !== 0x8b) throw new Error('not a gzip file');
    if (d[2] !== 8) throw new Error('not deflate');
    var flg = d[3], p = 10;
    if (flg & 4) { if (p + 2 > d.length) throw new Error('bad header'); p += 2 + (d[p] | (d[p + 1] << 8)); }
    if (flg & 8) { while (p < d.length && d[p] !== 0) p++; p++; }
    if (flg & 16) { while (p < d.length && d[p] !== 0) p++; p++; }
    if (flg & 2) p += 2;
    if (p >= d.length) throw new Error('bad header');
    return raw(d.subarray(p));
  }

  function utf8(bytes) {
    if (typeof TextDecoder === 'function') return new TextDecoder('utf-8').decode(bytes);
    var s = '', i = 0, c, c2, c3;
    while (i < bytes.length) {
      c = bytes[i++];
      if (c < 128) s += String.fromCharCode(c);
      else if (c > 191 && c < 224) { c2 = bytes[i++]; s += String.fromCharCode(((c & 31) << 6) | (c2 & 63)); }
      else { c2 = bytes[i++]; c3 = bytes[i++]; s += String.fromCharCode(((c & 15) << 12) | ((c2 & 63) << 6) | (c3 & 63)); }
    }
    return s;
  }

  return { gunzip: gunzip, utf8: utf8 };
})();

(function () {
  var ITEMS = [], SEEN = {}, IDX = [], page = 0, PAGE = 30, curCol = 'all', q = '', pendingQ = '';
  var TOTAL = 0, READY = false, BYTES_TOTAL = 0, BYTES_DONE = 0, W = null, IDX_MS = 0, LABEL = '', PAINTED = false;
  var PARTS = [], PART_BY_COL = {}, FETCHED = {}, FETCHING = {};
  var AR = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم', abudawud: 'سنن أبي داود', nasai: 'سنن النسائي', tirmidhi: 'جامع الترمذي', ibnmajah: 'سنن ابن ماجه', malik: 'موطأ مالك' };
  var SAH = { bukhari: 1, muslim: 1 };
  var BOOKS = {};
  var norm = window.NUR_NORM;
  function arrivalLine() {
    if (!TOTAL) return '';
    return READY ? num(TOTAL) : num(ITEMS.length) + ' / ' + num(TOTAL);
  }
  function introLine(hits) {
    var lead;
    if (curCol !== 'all' && PART_BY_COL[curCol] && !FETCHED[PART_BY_COL[curCol].file]) {
      lead = 'جارٍ تحميل ' + (AR[curCol] || curCol) + '…';
    } else if (q) {
      lead = num(hits || 0) + ' نتيجة.' + (READY ? '' : ' البحث يشمل ما وصل حتى الآن فقط.');
    } else {
      lead = READY
        ? num(TOTAL) + ' حديثًا.'
        : 'وصل ' + num(ITEMS.length) + ' من ' + num(TOTAL) + ' حديثًا حتى الآن، والباقي يُحمَّل.';
    }
    return lead + ' الدرجات آراء أصحابها كما وردت في المصدر، ولا نُصدر حكمًا من عندنا. الصحيحان يُذكران بوصفهما كتابين مُتلقَّيين بالقبول، لا بحكم على كل حديث.';
  }
  function setCount() {
    var sp = document.getElementById('h-cnt') || document.querySelector('.list-head span');
    if (sp) sp.textContent = arrivalLine();
    var it = document.querySelector('.h-intro');
    if (it && it.id !== 'h-msg') it.textContent = introLine();
  }
  function refreshCounts() { setCount(); }
  function refreshBody() {
    var b = document.getElementById('h-body');
    if (b) b.innerHTML = list();
    refreshCounts();
  }
  function startWorker() {
    if (W) return;
    try { W = new Worker('search-worker.js'); } catch (e) { W = null; return; }
    W.onmessage = function (e) {
      var d = e.data;
      IDX = IDX.concat(d.idx);
      IDX_MS += d.ms; window.NUR_IDX_MS = IDX_MS;
      var box = document.getElementById('h-q');
      if (box) box.placeholder = 'ابحث في الأحاديث';
      if (pendingQ && !q) { q = norm(pendingQ); page = 0; refreshBody(); }
    };
    W.onerror = function () { W = null; };
  }
  function indexBodies(bodies) {
    if (!bodies.length) return;
    if (W) { W.postMessage({ bodies: bodies }); return; }
    var t0 = Date.now();
    for (var i = 0; i < bodies.length; i++) IDX.push(norm(bodies[i]));
    IDX_MS += Date.now() - t0; window.NUR_IDX_MS = IDX_MS;
  }
  function matches(it, i) {
    if (curCol !== 'all' && it.c !== curCol) return false;
    if (!q) return true;
    if (i >= IDX.length) return false;   /* not indexed yet: it cannot be searched */
    return IDX[i].indexOf(q) !== -1;
  }
  function bookOf(it) {
    var b = BOOKS[it.c];
    if (!b) return '';
    var n = parseInt(String(it.n).replace(/\D/g, ''), 10) || 0;
    for (var i = 0; i < b.length; i++) if (b[i].from <= n && n <= b[i].to && b[i].ar) return b[i].ar;
    return '';
  }
  function card(it, i) {
    var h = '<article class="h-card">' +
      '<div class="h-meta"><span class="h-col">' + (AR[it.c] || it.c) + '</span>' +
      '<span class="h-num">رقم ' + num(it.n) + '</span></div>' +
      '<p class="h-ar">' + it.t + '</p>';
    /* the two Sahih books state their standing once, in the intro; a card carries
       the collection name in its meta row and the book name below, never a verdict */
    if (!SAH[it.c] && it.g && it.g.length) {
      h += '<p class="h-grade">' + it.g.map(function (g) { return g[0] + ': ' + g[1]; }).join(' · ') + '</p>';
    }
    var bk = bookOf(it);
    if (bk) h += '<p class="h-book">الكتاب: ' + bk + '</p>';
    return h + '</article>';
  }
  function list() {
    var out = [], shown = 0, total = 0;
    for (var i = 0; i < ITEMS.length; i++) {
      if (!matches(ITEMS[i], i)) continue;
      total++;
      if (shown < (page + 1) * PAGE) { out.push(card(ITEMS[i], i)); shown++; }
    }
    var more = total > shown;
    return '<div class="h-chips">' + ['all'].concat(Object.keys(AR)).map(function (c) {
      var lbl = c === 'all' ? 'الكل' : AR[c].replace('صحيح ', '').replace('سنن ', '').replace('جامع ', '').replace('موطأ ', '');
      return '<button class="h-chip' + (c === curCol ? ' is-on' : '') + '" type="button" data-fcol="' + c + '">' + lbl + '</button>';
    }).join('') + '</div>' +
      '<p class="h-intro">' + introLine(total) + '</p>' +
      '<div class="h-list">' + out.join('') + '</div>' +
      (more ? '<div style="padding:14px 0 30px;text-align:center"><button class="btn btn-primary" id="h-more">المزيد</button></div>' : '');
  }
  function paint() {
    var m = document.getElementById('main');
    m.innerHTML = '<div class="list-head"><h2>كل الأحاديث</h2><span>' + arrivalLine() + '</span></div>' +
      '<div class="h-chips" style="padding-bottom:8px"><input id="h-q" class="q-search" placeholder="' +
      (IDX.length ? 'ابحث في الأحاديث' : 'جارٍ تجهيز البحث…') + '" value="' + (q ? q : '') + '"></div>' +
      '<div id="h-body">' + list() + '</div>';
    PAINTED = true;
    document.getElementById('h-q').addEventListener('input', function () {
      var v = this.value; pendingQ = v; clearTimeout(paint._t);
      if (!IDX.length) return;
      paint._t = setTimeout(function () { q = norm(v); page = 0; var b = document.getElementById('h-body'); if (b) b.innerHTML = list(); }, 120);
    });
    m.addEventListener('click', function (e) {
      var t = e.target;
      if (t.id === 'h-more') { page++; var b = document.getElementById('h-body'); if (b) b.innerHTML = list(); }
      var c = t.getAttribute && t.getAttribute('data-fcol');
      if (c) {
        curCol = c; page = 0;
        var b2 = document.getElementById('h-body'); if (b2) b2.innerHTML = list();
        if (c !== 'all' && PART_BY_COL[c] && !FETCHED[PART_BY_COL[c].file]) fetchPart(PART_BY_COL[c]);
      }
    });
  }
  function isAr() { return document.documentElement.lang !== 'en'; }
  function num(n, dp) { return isAr() ? ard(n, dp) : (dp == null ? String(Math.round(n)) : Number(n).toFixed(dp)); }
  function pc() { return isAr() ? '\u066a' : '%'; }
  function onProgress(got, total) {
    if (PAINTED) { setCount(); return; }   /* the list is on screen: the count line carries the rest */
    var mb = function (b) { return num(b / 1048576, 1); };
    var tail = LABEL ? ' · ' + LABEL : '';
    if (!(total > 0) || got > total) {
      /* no usable total, or the counter and the total disagree: say what arrived and nothing more */
      shell('جارٍ تحميل الأحاديث…', null, 'وصل ' + mb(got) + ' ميغابايت' + tail);
      return;
    }
    var pct = Math.max(3, Math.min(99, Math.round(got / total * 100)));
    shell('جارٍ تحميل الأحاديث… ' + num(pct) + pc(), pct,
      'وصل ' + num(ITEMS.length) + ' من ' + num(TOTAL) + ' حديثًا · ' + mb(got) + ' من ' + mb(total) + ' ميغابايت' + tail);
  }
  function ard(n, dp) {
    var s = (dp == null) ? String(Math.round(n)) : Number(n).toFixed(dp);
    if (dp == null) {
      var neg = s.charAt(0) === '-';
      if (neg) s = s.slice(1);
      s = s.replace(/\B(?=(\d{3})+(?!\d))/g, '\u066c');
      if (neg) s = '-' + s;
    }
    var m = { '0': '\u0660', '1': '\u0661', '2': '\u0662', '3': '\u0663', '4': '\u0664', '5': '\u0665', '6': '\u0666', '7': '\u0667', '8': '\u0668', '9': '\u0669', '.': '\u066b' };
    return s.replace(/[0-9.]/g, function (c) { return m[c]; });
  }
  function skel(n) {
    var out = '';
    for (var i = 0; i < n; i++) {
      out += '<div class="h-card h-sk"><div class="h-meta"><span class="sk-line" style="width:96px"></span>' +
        '<span class="sk-line" style="width:44px"></span></div>' +
        '<span class="sk-line" style="height:13px;margin:8px 0"></span>' +
        '<span class="sk-line" style="height:13px;margin:8px 0;width:94%"></span>' +
        '<span class="sk-line" style="height:13px;margin:8px 0;width:86%"></span>' +
        '<span class="sk-line" style="height:13px;margin:8px 0;width:58%"></span></div>';
    }
    return out;
  }
  function shell(msg, pct, sub) {
    var m = document.getElementById('main');
    if (!m) return;
    if (!document.getElementById('h-bar')) {
      PAINTED = false;
      m.innerHTML = '<div class="list-head"><h2>كل الأحاديث</h2><span id="h-cnt"></span></div>' +
        '<div class="h-intro" id="h-msg" style="padding:10px 0 6px"></div>' +
        '<div class="h-track"><div id="h-bar"></div></div>' +
        '<div class="foot" id="h-sub" style="font-size:12.5px"></div>' +
        '<div class="h-list" id="h-sk">' + skel(6) + '</div>';
    }
    document.getElementById('h-msg').textContent = msg;
    document.getElementById('h-sub').textContent = sub || '';
    var bar = document.getElementById('h-bar');
    if (pct == null) { bar.className = 'is-pulse'; bar.style.width = '14%'; }
    else { bar.className = ''; bar.style.width = pct + '%'; }
  }
  function addItems(items) {
    var fresh = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i], k = it.c + ':' + it.n;
      if (SEEN[k]) continue;
      SEEN[k] = 1; ITEMS.push(it); fresh.push(it.t);
    }
    indexBodies(fresh);
    return fresh.length;
  }
  /* gzip decode: native where the WebView has it, the built-in inflater otherwise.
     A browser with neither gets its own message, not the network one. */
  function canDecompress() {
    if (typeof DecompressionStream === 'function' && typeof Response === 'function' && typeof ReadableStream === 'function') return true;
    return !!(window.MK_INFLATE && typeof window.MK_INFLATE.gunzip === 'function');
  }
  function inflateText(buf) {
    var bytes = new Uint8Array(buf);
    function local() {
      return new Promise(function (res, rej) {
        try { res(window.MK_INFLATE.utf8(window.MK_INFLATE.gunzip(bytes))); }
        catch (e) { e.mk = 'inflate'; rej(e); }
      });
    }
    if (typeof DecompressionStream === 'function' && typeof Response === 'function') {
      try {
        var b = new Response(buf).body;
        if (b && b.pipeThrough) {
          return new Response(b.pipeThrough(new DecompressionStream('gzip'))).text().catch(function () { return local(); });
        }
      } catch (e) { }
    }
    return local();
  }
  function fetchPack(url, base, expected) {
    return fetch(url).then(function (r) {
      var total = +(r.headers.get('content-length') || 0) || expected || 0;
      if (!r.body || !r.body.getReader || !(total > 0)) {
        return r.arrayBuffer().then(function (b) { onProgress(base + b.byteLength, BYTES_TOTAL, false); return b; });
      }
      var reader = r.body.getReader(), got = 0, chunks = [];
      return new Promise(function (res, rej) {
        (function step() {
          reader.read().then(function (x) {
            if (x.done) {
              var all = new Uint8Array(got), o = 0;
              chunks.forEach(function (c) { all.set(c, o); o += c.length; });
              return res(all.buffer);
            }
            chunks.push(x.value); got += x.value.length;
            onProgress(base + got, BYTES_TOTAL, false);
            step();
          }).catch(rej);
        })();
      });
    }).then(function (buf) {
      return inflateText(buf);
    }).then(function (txt) { return JSON.parse(txt).items; });
  }
  function load() {
    if (ITEMS.length) { paint(); return; }
    if (!canDecompress()) {
      var mm = document.getElementById('main');
      if (mm) mm.innerHTML = '<p class="h-intro" style="padding:30px 0">هذا المتصفح لا يستطيع فكّ ضغط بيانات الأحاديث. حدّث المتصفح أو تطبيق النظام ثم أعد المحاولة.</p>';
      return;
    }
    shell('جارٍ تحميل الأحاديث…', null, '');
    fetch('data/hd/manifest.json').then(function (r) { return r.json(); }).then(function (man) {
      TOTAL = man.total;
      PARTS = man.parts;
      man.parts.forEach(function (p) { PART_BY_COL[p.col] = p; });
      BYTES_TOTAL = man.parts.reduce(function (a, p) { return a + p.gz_bytes; }, 0) + (man.head_bytes || 0);
      setCount();
      return fetchPack('data/' + man.headFile, 0, man.head_bytes).then(function (items) {
        BYTES_DONE = man.head_bytes || 0;
        addItems(items);
        setCount();
        paint();                       /* cards land on the head, before the rest is in */
        startWorker();
        return streamParts(man.parts);
      });
    }).catch(function (err) {
      try { console.error('NUR load failed', (err && (err.stack || err.message)) || err); } catch (e) { }
      var m = document.getElementById('main');
      if (m) m.innerHTML = '<p class="h-intro" style="padding:30px 0">' + ((err && err.mk === 'inflate')
        ? 'تعذّر قراءة بيانات الأحاديث من ملفاتها. أعد المحاولة، وإن تكرر فحدّث المتصفح.'
        : 'تعذّر تحميل الأحاديث. تحقّق من الاتصال ثم أعد المحاولة.') + '</p>';
    });
  }
  function fetchPart(p) {
    if (FETCHED[p.file] || FETCHING[p.file]) return FETCHING[p.file] || Promise.resolve();
    LABEL = AR[p.col] || p.col;
    var pr = fetchPack('data/' + p.file, BYTES_DONE, p.gz_bytes).then(function (items) {
      FETCHED[p.file] = 1; FETCHING[p.file] = null;
      addItems(items);
      BYTES_DONE += p.gz_bytes;
      onProgress(BYTES_DONE, BYTES_TOTAL, true);
      if (curCol === p.col) { page = 0; refreshBody(); } else { refreshCounts(); }
    }).catch(function () { FETCHING[p.file] = null; });
    FETCHING[p.file] = pr;
    return pr;
  }
  function streamParts(parts) {
    var i = 0;
    function next() {
      if (i >= parts.length) {
        READY = true;
        BYTES_DONE = BYTES_TOTAL;
        if (q) { page = 0; refreshBody(); } else { refreshCounts(); }
        return Promise.resolve();
      }
      var p = parts[i++];
      if (FETCHED[p.file]) return next();
      return fetchPart(p).then(next);
    }
    return next();
  }
  window.NUR_HADITH_ALL = { load: load };
})();
