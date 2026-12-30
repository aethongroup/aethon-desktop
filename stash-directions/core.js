/* STASH directions - the shared core.
 *
 * Every number on every page comes from here, and everything here is real: the files are the ones a person
 * actually added, stored in this browser's IndexedDB; the storage figure is the browser's own estimate for this
 * origin; the download counts and the watch time are recorded as they happen. Nothing is seeded, nothing is
 * drawn, and a page that has no data says it has no data rather than showing a pretty zero-shaped lie.
 *
 * The ten directions share this file and nothing else. Each page has its own structure and its own look.
 */
(function () {
  'use strict';

  var DB_NAME = 'stash-directions';
  var DB_VERSION = 1;
  var dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      var r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains('files')) {
          var f = db.createObjectStore('files', { keyPath: 'id' });
          f.createIndex('addedAt', 'addedAt');
        }
        if (!db.objectStoreNames.contains('jobs')) {
          var j = db.createObjectStore('jobs', { keyPath: 'id' });
          j.createIndex('startedAt', 'startedAt');
        }
        if (!db.objectStoreNames.contains('events')) {
          var e = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
          e.createIndex('at', 'at');
        }
      };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
    return dbp;
  }

  function tx(store, mode) {
    return open().then(function (db) {
      return db.transaction(store, mode).objectStore(store);
    });
  }

  function req(r) {
    return new Promise(function (res, rej) {
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }

  /* ---------- files ---------- */

  function addFile(file) {
    return tx('files', 'readwrite').then(function (s) { return req(s.put(file)); });
  }

  function allFiles() {
    return tx('files', 'readonly').then(function (s) { return req(s.getAll()); })
      .then(function (list) {
        list.sort(function (a, b) { return b.addedAt - a.addedAt; });
        return list;
      });
  }

  function getFile(id) {
    return tx('files', 'readonly').then(function (s) { return req(s.get(id)); });
  }

  function deleteFile(id) {
    return tx('files', 'readwrite').then(function (s) { return req(s.delete(id)); });
  }

  /* ---------- events: what actually happened ---------- */

  function log(kind, data) {
    return tx('events', 'readwrite').then(function (s) {
      return req(s.add({ kind: kind, at: Date.now(), data: data || {} }));
    });
  }

  function allEvents() {
    return tx('events', 'readonly').then(function (s) { return req(s.getAll()); });
  }

  /* ---------- storage: the browser's own figure, not a percentage of an invented disk ---------- */

  function storage() {
    if (!navigator.storage || !navigator.storage.estimate) {
      return Promise.resolve({ usage: 0, quota: 0, measured: false });
    }
    return navigator.storage.estimate().then(function (e) {
      return { usage: e.usage || 0, quota: e.quota || 0, measured: true };
    });
  }

  /* ---------- jobs: what is downloading right now, and what died trying ---------- */

  function putJob(job) {
    return tx('jobs', 'readwrite').then(function (s) { return req(s.put(job)); });
  }

  function allJobs() {
    return tx('jobs', 'readonly').then(function (s) { return req(s.getAll()); })
      .then(function (list) { list.sort(function (a, b) { return b.startedAt - a.startedAt; }); return list; });
  }

  /* A job that says RUNNING while no page is downloading it is a download the person closed the tab on. Saying
     so is the honest half of the app's resume story: the browser cannot carry on from a closed tab, and a row
     that claims to be downloading for ever is worse than a row that says it stopped. */
  function sweepJobs() {
    return allJobs().then(function (jobs) {
      var stale = jobs.filter(function (j) { return j.state === 'running'; });
      return Promise.all(stale.map(function (j) {
        j.state = 'interrupted';
        j.why = 'the page was closed before it finished';
        return putJob(j);
      })).then(function () { return jobs; });
    });
  }

  /* ---------- a real download: fetch, count the bytes, keep the blob ---------- */

  /* onProgress(done, total). Resolves with the stored file record. Rejects with a sentence a person can read:
     the failure kinds are the app's own (http status, network, unsupported, cancelled). */
  function download(url, onProgress, opts) {
    opts = opts || {};
    var name = opts.name || nameFromUrl(url);
    var ctl = new AbortController();
    var started = Date.now();
    var job = { id: 'j' + started + '-' + Math.random().toString(36).slice(2, 6), url: url, name: name,
                state: 'running', startedAt: started, done: 0, total: 0 };
    putJob(job);
    log('download-started', { url: url, name: name });

    return fetch(url, { signal: ctl.signal, mode: 'cors' }).then(function (res) {
      if (!res.ok) {
        throw new Error('the server answered ' + res.status + ' ' + (res.statusText || ''));
      }
      var total = Number(res.headers.get('content-length') || 0);
      var type = res.headers.get('content-type') || 'application/octet-stream';
      if (!res.body || !res.body.getReader) {
        return res.blob().then(function (b) { return { blob: b, type: type, total: b.size }; });
      }
      var reader = res.body.getReader();
      var chunks = [];
      var done = 0;
      function pump() {
        return reader.read().then(function (step) {
          if (step.done) return { blob: new Blob(chunks, { type: type }), type: type, total: total || done };
          chunks.push(step.value);
          done += step.value.length;
          job.done = done; job.total = total || 0;
          if (done % (256 * 1024) < step.value.length) putJob(job);
          if (onProgress) onProgress(done, total);
          return pump();
        });
      }
      return pump();
    }).then(function (got) {
      var file = {
        id: 'f' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        name: name,
        url: url,
        type: got.type,
        size: got.blob.size,
        addedAt: Date.now(),
        tookMs: Date.now() - started,
        blob: got.blob
      };
      job.state = 'done'; job.size = file.size; putJob(job);
      return addFile(file).then(function () {
        return log('download-done', { url: url, name: name, size: file.size, tookMs: file.tookMs });
      }).then(function () { return file; });
    }).catch(function (e) {
      var why = e && e.name === 'AbortError'
        ? 'cancelled'
        : (e && e.message ? e.message : 'the network refused it');
      job.state = 'failed'; job.why = why; putJob(job);
      log('download-failed', { url: url, why: why });
      throw new Error(why);
    });
  }

  function nameFromUrl(url) {
    try {
      var u = new URL(url);
      var last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
      return last || (u.hostname + '-file');
    } catch (e) {
      return 'file';
    }
  }

  /* ---------- the numbers every page shows ---------- */

  function summary() {
    return Promise.all([allFiles(), allEvents(), storage()]).then(function (r) {
      var files = r[0], events = r[1], st = r[2];
      var downloads = events.filter(function (e) { return e.kind === 'download-done'; }).length;
      var failed = events.filter(function (e) { return e.kind === 'download-failed'; }).length;
      var watch = events.reduce(function (n, e) {
        return n + (e.kind === 'watch' ? (e.data.seconds || 0) : 0);
      }, 0);
      var bytes = files.reduce(function (n, f) { return n + (f.size || 0); }, 0);
      var out = {
        files: files,
        fileCount: files.length,
        bytes: bytes,
        downloads: downloads,
        failed: failed,
        watchSeconds: watch,
        storage: st
      };
      cachePut(out);
      return out;
    });
  }

  /* ---------- the last known summary, so a page paints before the database answers ----------
     IndexedDB is asynchronous and a page that waits for it shows an empty screen for a moment - which reads as
     "nothing here" when the truth is "not read yet". The last summary is kept in localStorage and painted
     first; the real read replaces it a tick later. It is a cache of a measurement, never a substitute for one:
     if it is missing, the page says nothing rather than inventing a zero. */
  var CACHE_KEY = 'stash.summary.v1';

  function cachePut(m) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        at: Date.now(),
        fileCount: m.fileCount, bytes: m.bytes, downloads: m.downloads,
        failed: m.failed, watchSeconds: m.watchSeconds,
        storage: { usage: m.storage.usage, quota: m.storage.quota, measured: m.storage.measured }
      }));
    } catch (e) { /* a full or blocked localStorage is not a reason to break a page */ }
  }

  function summaryCached() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var c = JSON.parse(raw);
      c.storage = c.storage || { usage: 0, quota: 0, measured: false };
      c.cachedAt = c.at;
      return c;
    } catch (e) { return null; }
  }

  /* ---------- formatting ---------- */

  function bytes(n) {
    if (!n) return '0 B';
    var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (i === 0 ? Math.round(v) : (v < 10 ? v.toFixed(1) : Math.round(v))) + ' ' + u[i];
  }

  function duration(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    function two(x) { return x < 10 ? '0' + x : '' + x; }
    return h > 0 ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s);
  }

  function ago(ms, lang) {
    var d = Date.now() - ms;
    var m = Math.round(d / 60000);
    if (m < 1) return lang === 'ar' ? 'الآن' : 'now';
    if (m < 60) return lang === 'ar' ? 'قبل ' + m + ' د' : m + 'm ago';
    var h = Math.round(m / 60);
    if (h < 24) return lang === 'ar' ? 'قبل ' + h + ' س' : h + 'h ago';
    var days = Math.round(h / 24);
    return lang === 'ar' ? 'قبل ' + days + ' ي' : days + 'd ago';
  }

  /* ---------- language and theme, shared by every direction ---------- */

  var STRINGS = {
    en: {
      'app.name': 'STASH',
      'app.tag': 'Your Digital Media Ecosystem',
      'nav.home': 'Home',
      'nav.timeline': 'Timeline',
      'nav.library': 'Library',
      'nav.workflow': 'Workflow',
      'nav.files': 'Files',
      'nav.player': 'Player',
      'nav.ai': 'Assistant',
      'nav.sync': 'Sync',
      'nav.stats': 'Stats',
      'nav.system': 'System',
      'act.add': 'Add a link',
      'act.ask': 'Ask',
      'act.play': 'Play',
      'act.delete': 'Delete',
      'act.back': 'Back',
      'lbl.downloads': 'Downloads',
      'lbl.views': 'Views',
      'lbl.watch': 'Watch time',
      'lbl.storage': 'Storage',
      'lbl.used': 'used',
      'lbl.of': 'of',
      'lbl.all': 'All',
      'lbl.downloading': 'Downloading',
      'lbl.complete': 'Complete',
      'lbl.empty': 'Nothing here yet',
      'lbl.empty.why': 'Add a link and it appears here, for real.',
      'lbl.real': 'measured on this device',
      'msg.fetching': 'Fetching',
      'msg.done': 'Saved',
      'msg.failed': 'Failed',
      'msg.nolink': 'Paste a link that points straight at a file (mp4, m4a, mp3). A page link cannot be fetched by a browser.',
      'msg.needserver': 'Sync needs a server, and STASH has none yet.',
      'msg.premium': 'Premium is not for sale: payments are off in STASH.',
      'msg.ainokey': 'The assistant answers from your own library. It has no model behind it yet, and it says so instead of inventing an answer.',
      'theme.day': 'Day',
      'theme.night': 'Night'
    },
    ar: {
      'app.name': 'ستاش',
      'app.tag': 'منظومة الوسائط الرقمية بتاعتك',
      'nav.home': 'الرئيسية',
      'nav.timeline': 'الخط الزمني',
      'nav.library': 'المكتبة',
      'nav.workflow': 'سير العمل',
      'nav.files': 'الملفات',
      'nav.player': 'المشغل',
      'nav.ai': 'المساعد',
      'nav.sync': 'المزامنة',
      'nav.stats': 'الإحصائيات',
      'nav.system': 'النظام',
      'act.add': 'ضيف رابط',
      'act.ask': 'اسأل',
      'act.play': 'شغّل',
      'act.delete': 'امسح',
      'act.back': 'رجوع',
      'lbl.downloads': 'التحميلات',
      'lbl.views': 'المشاهدات',
      'lbl.watch': 'وقت المشاهدة',
      'lbl.storage': 'المساحة',
      'lbl.used': 'مستخدم',
      'lbl.of': 'من',
      'lbl.all': 'الكل',
      'lbl.downloading': 'بيتحمّل',
      'lbl.complete': 'خلص',
      'lbl.empty': 'مفيش حاجة هنا لسه',
      'lbl.empty.why': 'ضيف رابط وهتلاقيه هنا، بجد.',
      'lbl.real': 'مقيس على الجهاز ده',
      'msg.fetching': 'بيجيب',
      'msg.done': 'اتحفظ',
      'msg.failed': 'فشل',
      'msg.nolink': 'الصق رابط لملف مباشر (mp4 أو m4a أو mp3). رابط صفحة مش هينفع المتصفح يوصله.',
      'msg.needserver': 'المزامنة محتاجة سيرفر، وستاش لسه مفيش عنده سيرفر.',
      'msg.premium': 'بريميوم مش للبيع: الدفع مقفول في ستاش.',
      'msg.ainokey': 'المساعد بيجاوب من مكتبتك. مفيش موديل وراه لسه، وبيقول كده بدل ما يخترع إجابة.',
      'theme.day': 'نهار',
      'theme.night': 'ليل'
    }
  };

  var state = {
    lang: localStorage.getItem('stash.lang') || 'ar',
    theme: localStorage.getItem('stash.theme') || 'night'
  };

  function t(key, a) {
    var pack = STRINGS[state.lang] || STRINGS.en;
    var s = pack[key] != null ? pack[key] : (STRINGS.en[key] != null ? STRINGS.en[key] : key);
    return a == null ? s : s.replace('%s', a);
  }

  /* Translates everything inside root. The argument matters: a page that renders a card after load calls
     apply(card), and a version that always read the whole document left that card's labels as raw keys. */
  function apply(root) {
    var el = root || document;
    document.documentElement.setAttribute('lang', state.lang);
    document.documentElement.setAttribute('dir', state.lang === 'ar' ? 'rtl' : 'ltr');
    document.body.setAttribute('data-theme', state.theme);
    var nodes = el.querySelectorAll('[data-t]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = t(nodes[i].getAttribute('data-t'));
    }
    var ph = el.querySelectorAll('[data-t-ph]');
    for (var j = 0; j < ph.length; j++) {
      ph[j].setAttribute('placeholder', t(ph[j].getAttribute('data-t-ph')));
    }
  }

  function setLang(lang) {
    state.lang = lang;
    localStorage.setItem('stash.lang', lang);
    apply();
    if (window.onStashChange) window.onStashChange();
  }

  function setTheme(theme) {
    state.theme = theme;
    localStorage.setItem('stash.theme', theme);
    apply();
    if (window.onStashChange) window.onStashChange();
  }

  function toggleLang() { setLang(state.lang === 'ar' ? 'en' : 'ar'); }
  function toggleTheme() { setTheme(state.theme === 'night' ? 'day' : 'night'); }

  window.Stash = {
    t: t, apply: apply, lang: function () { return state.lang; },
    theme: function () { return state.theme; },
    setLang: setLang, setTheme: setTheme, toggleLang: toggleLang, toggleTheme: toggleTheme,
    download: download, allFiles: allFiles, getFile: getFile, deleteFile: deleteFile,
    log: log, allEvents: allEvents, summary: summary, storage: storage,
    allJobs: allJobs, sweepJobs: sweepJobs, summaryCached: summaryCached,
    bytes: bytes, duration: duration, ago: ago
  };
})();
