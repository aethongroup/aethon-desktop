/* Offline recitations. Nothing is bundled and nothing is mirrored: the visitor's own browser
   fetches the verse files from everyayah.com, exactly as when playing, and keeps them in the
   device cache the service worker already reads (mk-audio-v4). Remove deletes them again. */
(function () {
  'use strict';
  var AUD = 'mk-audio-v4', BASE = 'https://everyayah.com/data/';
  var jobs = {};   // id -> {cancel:bool}

  function lang() { return document.documentElement.lang === 'en' ? 'en' : 'ar'; }
  function num(n) { return lang() === 'en' ? String(n) : String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
  function dir() { try { return localStorage.getItem('mk-reciter') || 'Alafasy_64kbps'; } catch (e) { return 'Alafasy_64kbps'; } }
  function recName() { var n = document.querySelector('.rec-name'); return n ? n.textContent : ''; }
  function pad3(n) { n = String(n); while (n.length < 3) n = '0' + n; return n; }
  function url(d, k, a) { return BASE + d + '/' + pad3(k) + pad3(a) + '.mp3'; }
  function mb(b) {
    var v = b / 1048576, s = v >= 10 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1);
    if (lang() === 'en') return s + ' MB';
    return num(s).replace('.', '٫') + ' م.ب';
  }
  var T = {
    ar: { dl: 'تنزيل للاستماع بلا إنترنت', dlRest: 'تنزيل الباقي', rm: 'حذف التنزيل', cancel: 'إلغاء', offline: 'متاحة بلا إنترنت',
      partial: 'جزء منها محفوظ', verses: 'آية', of: 'من', fail: 'توقف التنزيل عند الآية', failEnd: '. ما نزل يبقى محفوظًا، ويمكنك المتابعة.', hint: 'التلاوة بصوت ',
      noCache: 'هذا المتصفح لا يحفظ الصوت على الجهاز.', noQ: 'تعذّر تحميل بيانات السورة.',
      norec: 'هذه السورة غير مسجّلة بصوت {who}.', norecWho: 'هذا القارئ', pick: 'اختر قارئًا آخر',
      promise: 'الصوت يعمل بلا إنترنت لهذه السورة بعد التنزيل. والآية التي تشغّلها مرة تُحفظ وحدها، والسورة التي لم تفتحها ليست على الجهاز.' },
    en: { dl: 'Download for offline listening', dlRest: 'Download the rest', rm: 'Remove download', cancel: 'Cancel', offline: 'Available offline',
      partial: 'Partly saved', verses: 'verses', of: 'of', fail: 'Download stopped at verse', failEnd: '. What was saved is kept, and you can carry on.', hint: 'Recitation by ',
      noCache: 'This browser cannot keep audio on the device.', noQ: 'Could not load this surah\'s data.',
      norec: 'This surah is not recorded by {who}.', norecWho: 'this reciter', pick: 'Choose another reciter',
      promise: 'Audio plays offline for this surah once it is downloaded. A verse you play is kept on its own, and a surah you never open is not on the device.' }
  };

  function parse(s) { return String(s).split(',').map(function (x) { var p = x.split(':'); return [+p[0], +p[1]]; }); }

  function itemsOfSurah(n, count) { var o = [], a; for (a = 1; a <= count; a++) o.push([n, a]); return o; }
  function join(items) { return items.map(function (i) { return i[0] + ':' + i[1]; }).join(','); }

  /* the ayah count of a surah comes from data/quran.js, loaded here if this screen has not needed it yet */
  function ensureQ(cb) {
    if (window.MK_QURAN) { cb(); return; }
    var w = window.__NUR_OFF_Q || (window.__NUR_OFF_Q = []);
    w.push(cb);
    if (w.length > 1) return;
    var el = document.createElement('script');
    el.src = 'data/quran.js?v=4';
    el.onload = el.onerror = function () {
      var q = window.__NUR_OFF_Q || []; window.__NUR_OFF_Q = null;
      q.forEach(function (f) { f(); });
    };
    document.head.appendChild(el);
  }
  function surahCount(n) {
    var l = (window.MK_QURAN && window.MK_QURAN.surahs) || [], i;
    for (i = 0; i < l.length; i++) if (+l[i].n === +n) return +l[i].ayahs;
    return 0;
  }
  /* one download control for a whole surah. data-qn is resolved to the ayah list on bind. */
  function surahRow(n, label) {
    return '<div class="off-row" data-off="s' + n + '" data-qn="' + n + '">' +
      (label ? '<p class="off-lbl">' + label + '</p>' : '') + '</div>';
  }

  /* The mark must not lie. A cache entry can be there and be short - a truncated write keeps the
     header it was stored with - and that is exactly the entry that fails when there is no network.
     So a stored verse counts as saved only when the bytes in the cache are the length the response
     says it is. The bytes are counted by streaming them, and the result is remembered for the
     session so a repaint does not read them again. */
  var verified = {};
  function bodyLen(res) {
    if (!res.body || !res.body.getReader) return res.arrayBuffer().then(function (b) { return b.byteLength; });
    var rd = res.body.getReader(), n = 0;
    function step() {
      return rd.read().then(function (r) { if (r.done) return n; n += r.value.length; return step(); });
    }
    return step();
  }
  function verifyOne(u, hit) {
    if (verified[u]) return Promise.resolve(true);
    var cl = +(hit.headers.get('content-length') || 0);
    if (!cl) return Promise.resolve(false);
    return bodyLen(hit.clone()).then(function (n) {
      if (n === cl) { verified[u] = cl; return true; }
      return false;
    }).catch(function () { return false; });
  }
  function scan(items, d) {
    return caches.open(AUD).then(function (c) {
      return Promise.all(items.map(function (it) { return c.match(url(d, it[0], it[1])); })).then(function (hits) {
        var urls = items.map(function (it) { return url(d, it[0], it[1]); });
        var ok = new Array(hits.length), next = 0;
        function worker() {
          if (next >= hits.length) return Promise.resolve();
          var i = next++;
          var h = hits[i];
          if (!h || h.status !== 200) { ok[i] = false; return worker(); }
          return verifyOne(urls[i], h).then(function (good) { ok[i] = good; return worker(); });
        }
        return Promise.all([worker(), worker(), worker(), worker()]).then(function () {
          var have = 0, bytes = 0;
          for (var i = 0; i < hits.length; i++) if (ok[i]) { have++; bytes += verified[urls[i]] || 0; }
          return { have: have, bytes: bytes, total: items.length, ok: ok };
        });
      });
    });
  }

  /* EveryAyah folders are not all the whole mushaf - Mustafa Ismail carries 71 surahs - so the
     download card says what the player says instead of offering a fetch that cannot finish. */
  function missOf(k) {
    var list = window.MK_RECITERS || [], d = dir(), i;
    for (i = 0; i < list.length; i++) {
      if (list[i].dir === d) return !!(list[i].miss && list[i].miss.indexOf(+k) > -1);
    }
    return false;
  }
  function paint(el, st, running, note) {
    var L = T[lang()], id = el.getAttribute('data-off');
    var qn = +(el.getAttribute('data-qn') || 0);
    if (qn && missOf(qn)) {
      el.setAttribute('data-state', 'none');
      /* one sentence with the reciter's name inside it, not a name appended as its own statement */
      el.innerHTML = '<div class="off-top"><b>' + L.norec.replace('{who}', recName() || L.norecWho) + '</b></div>' +
        '<div class="off-acts"><button type="button" class="mini-btn" data-off-act="pick">' + L.pick + '</button></div>';
      return;
    }
    var state = running ? 'run' : (st.have >= st.total ? 'done' : (st.have > 0 ? 'part' : 'idle'));
    el.setAttribute('data-state', state);
    var who = '<span class="off-who">' + L.hint + recName() + '</span>';
    var html;
    if (state === 'run') {
      var pct = Math.round(100 * st.have / st.total);
      html = '<div class="off-top"><b>' + num(st.have) + ' ' + L.of + ' ' + num(st.total) + '</b><span>' + mb(st.bytes) + '</span></div>' +
        '<div class="off-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' +
        '<div class="off-acts"><button type="button" class="mini-btn" data-off-act="cancel">' + L.cancel + '</button></div>';
    } else if (state === 'done') {
      html = '<div class="off-top"><b class="off-ok">✓ ' + L.offline + '</b><span>' + num(st.total) + ' ' + L.verses + ' · ' + mb(st.bytes) + '</span></div>' + who +
        '<div class="off-acts"><button type="button" class="mini-btn" data-off-act="remove">' + L.rm + '</button></div>';
    } else {
      html = '<div class="off-top"><b>' + (state === 'part' ? L.partial + ' · ' + num(st.have) + ' ' + L.of + ' ' + num(st.total) : L.dl) + '</b>' +
        (state === 'part' ? '<span>' + mb(st.bytes) + '</span>' : '') + '</div>' + who +
        (note ? '<div class="off-note">' + note + '</div>' : '') +
        '<div class="off-acts"><button type="button" class="mini-btn off-go" data-off-act="get">' + (state === 'part' ? L.dlRest : L.dl) + '</button>' +
        (state === 'part' ? '<button type="button" class="mini-btn" data-off-act="remove">' + L.rm + '</button>' : '') + '</div>';
    }
    el.innerHTML = html + '<div class="off-promise">' + L.promise + '</div>';
  }

  function refresh(el) {
    if (!el || !window.caches) { if (el) el.innerHTML = '<div class="off-note">' + T[lang()].noCache + '</div>'; return Promise.resolve(); }
    var items = parse(el.getAttribute('data-items'));
    return scan(items, dir()).then(function (st) { paint(el, st, !!jobs[el.getAttribute('data-off') + '|' + dir()], null); });
  }

  function get(el) {
    var id = el.getAttribute('data-off'), d = dir(), key = id + '|' + d, items = parse(el.getAttribute('data-items'));
    if (jobs[key]) return;
    var job = jobs[key] = { cancel: false };
    if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist(); } catch (e) { } }
    caches.open(AUD).then(function (c) {
      return scan(items, d).then(function (st0) {
        var st = { have: st0.have, bytes: st0.bytes, total: items.length };
        /* "download the rest" must mean the same thing the mark means: a stored verse that is
           short is fetched again, not counted as done because an entry exists */
        var todo = items.filter(function (it, i) { return !st0.ok[i]; });
        return Promise.resolve().then(function () {
          paint(el, st, true);
          var failed = false, stoppedAt = 0, next = 0;
          function attempt(u, n) {
            /* a short entry has to go before the fetch: the service worker answers a request for it
               from its own cache, so a plain fetch would hand back the same truncated bytes */
            return c.delete(u).catch(function () {}).then(function () { return fetch(u, { mode: 'cors' }); }).then(function (res) {
              if (!res.ok) throw new Error('http ' + res.status);
              return res.clone().arrayBuffer().then(function (buf) {
                return c.put(new Request(u), res).then(function () { verified[u] = buf.byteLength; st.have++; st.bytes += buf.byteLength; paint(el, st, true); });
              });
            }).catch(function (e) {
              /* a phone drops one file out of a hundred. Try it again before giving up on the surah. */
              if (n >= 3) throw e;
              return new Promise(function (r) { setTimeout(r, 400 * n); }).then(function () { return attempt(u, n + 1); });
            });
          }
          function worker() {
            if (job.cancel || failed || next >= todo.length) return Promise.resolve();
            var it = todo[next++], u = url(d, it[0], it[1]);
            return attempt(u, 1).catch(function () { if (!failed) { failed = true; stoppedAt = it[1]; } }).then(worker);
          }
          return Promise.all([worker(), worker(), worker()]).then(function () { return failed ? stoppedAt : 0; });
        });
      });
    }).then(function (stoppedAt) {
      delete jobs[key];
      return scan(items, d).then(function (st) {
        var note = stoppedAt ? (T[lang()].fail + ' ' + num(stoppedAt) + ' ' + T[lang()].of + ' ' + num(st.total) + T[lang()].failEnd) : null;
        paint(el, st, false, note);
      });
    }).catch(function () { delete jobs[key]; refresh(el); });
  }

  function remove(el) {
    var d = dir(), items = parse(el.getAttribute('data-items'));
    items.forEach(function (it) { delete verified[url(d, it[0], it[1])]; });
    caches.open(AUD).then(function (c) { return Promise.all(items.map(function (it) { return c.delete(url(d, it[0], it[1])); })); }).then(function () { refresh(el); });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-off-act]');
    if (!b) return;
    var el = b.closest('.off-row'); if (!el) return;
    e.preventDefault(); e.stopPropagation();
    var act = b.getAttribute('data-off-act');
    if (act === 'pick') { var rb = document.getElementById('recBtn'); if (rb) rb.click(); }
    else if (act === 'get') get(el);
    else if (act === 'remove') remove(el);
    else if (act === 'cancel') { var j = jobs[el.getAttribute('data-off') + '|' + dir()]; if (j) j.cancel = true; }
  }, true);

  function bind(root) {
    var els = (root || document).querySelectorAll('.off-row');
    if (!els.length) return;
    ensureQ(function () {
      Array.prototype.forEach.call(els, function (el) {
        if (!el.getAttribute('data-items')) {
          var c = surahCount(el.getAttribute('data-qn'));
          if (!c) { el.innerHTML = '<div class="off-note">' + T[lang()].noQ + '</div>'; return; }
          el.setAttribute('data-items', join(itemsOfSurah(+el.getAttribute('data-qn'), c)));
        }
        refresh(el);
      });
    });
  }
  function summary() {
    if (!window.caches) return Promise.resolve({ files: 0, bytes: 0 });
    return caches.open(AUD).then(function (c) {
      return c.keys().then(function (ks) {
        return Promise.all(ks.map(function (k) { return c.match(k).then(function (h) { return h && h.status === 200 ? +(h.headers.get('content-length') || 0) : 0; }); }))
          .then(function (sz) { return { files: sz.length, bytes: sz.reduce(function (a, b) { return a + b; }, 0) }; });
      });
    });
  }
  function clearAll() { return window.caches ? caches.delete(AUD) : Promise.resolve(); }

  window.NUR_OFF = { surahRow: surahRow, bind: bind, refresh: function () { bind(document); }, summary: summary, clearAll: clearAll, mb: mb };
})();
