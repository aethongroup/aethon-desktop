/* نور — التحفيظ: تكرار الآية، إخفاء الكلمات وإظهارها، ومراجعة مجدولة. يعمل بلا اتصال. */
(function () {
  'use strict';

  var KEY = 'mk-hifz';
  var SCHED = [1, 3, 7, 14, 30];          /* أيام بين المراجعات */
  var DEFAULT_REC = 'Alafasy_64kbps';
  var lang = 'ar';
  var rec = null;                          /* مشغل مستقل حتى لا يتعارض مع مشغل القارئ */
  var playing = null;                      /* {k,a,left,btn} */

  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { return null; }
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function addDays(n) {
    var d = new Date();
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function load() {
    try {
      var raw = JSON.parse(ls(KEY) || 'null');
      if (raw && raw.items) return raw;
    } catch (e) { }
    return { items: {} };
  }
  function save(db) { ls(KEY, JSON.stringify(db)); }
  function key(k, a) { return k + ':' + a; }

  function has(k, a) { return !!load().items[key(k, a)]; }

  function add(k, a) {
    var db = load();
    var id = key(k, a);
    if (db.items[id]) return db.items[id];
    db.items[id] = { k: k, a: a, stage: 0, added: today(), due: addDays(1), seen: 0 };
    save(db);
    return db.items[id];
  }
  function drop(k, a) {
    var db = load();
    delete db.items[key(k, a)];
    save(db);
  }
  function reviewed(k, a) {
    var db = load();
    var it = db.items[key(k, a)];
    if (!it) return;
    it.stage = Math.min(it.stage + 1, SCHED.length - 1);
    it.seen = (it.seen || 0) + 1;
    it.due = addDays(SCHED[it.stage]);
    save(db);
  }
  function dueList() {
    var db = load(), t = today(), out = [];
    for (var id in db.items) if (db.items.hasOwnProperty(id) && db.items[id].due <= t) out.push(db.items[id]);
    out.sort(function (x, y) { return x.due < y.due ? -1 : x.due > y.due ? 1 : 0; });
    return out;
  }
  function laterList() {
    var db = load(), t = today(), out = [];
    for (var id in db.items) if (db.items.hasOwnProperty(id) && db.items[id].due > t) out.push(db.items[id]);
    out.sort(function (x, y) { return x.k - y.k || x.a - y.a; });
    return out;
  }
  function total() {
    var db = load(), n = 0;
    for (var id in db.items) if (db.items.hasOwnProperty(id)) n++;
    return n;
  }

  /* ---------- الصوت ---------- */
  function pad3(n) { return ('00' + n).slice(-3); }
  function reciterDir() {
    var d = ls('mk-reciter');
    var list = window.MK_RECITERS || [{ dir: DEFAULT_REC }];
    for (var i = 0; i < list.length; i++) if (list[i].dir === d) return d;
    return DEFAULT_REC;
  }
  function remoteSrc(k, a) { return 'https://everyayah.com/data/' + reciterDir() + '/' + pad3(k) + pad3(a) + '.mp3'; }
  /* local file first (works offline), then stream when it is missing */
  function srcList(k, a) { return [remoteSrc(k, a)]; }

  function stop() {
    if (rec) { try { rec.pause(); } catch (e) { } }
    if (playing && playing.btn) playing.btn.textContent = playing.btn.getAttribute('data-label') || '▶';
    playing = null;
  }

  function repeat(k, a, times, btn) {
    stop();
    if (!rec) rec = new Audio();
    var appAudio = document.getElementById('audio');
    if (appAudio && !appAudio.paused) { try { appAudio.pause(); } catch (e) { } }
    var left = times;
    var label = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', label);
    var list = srcList(k, a);
    function giveUp() {
      btn.textContent = label;
      playing = null;
      btn.setAttribute('data-nosrc', '1');
      btn.title = lang === 'ar' ? 'لا يوجد صوت لهذه الآية' : 'No audio for this verse';
    }
    function load(i) {
      if (i >= list.length) { giveUp(); return; }
      var settled = false;
      function next(e) {
        if (settled) return;
        settled = true;
        if (e && e.name === 'NotAllowedError') { btn.textContent = label; playing = null; return; }
        load(i + 1);
      }
      rec.onerror = next;
      rec.src = list[i];
      var p = rec.play();
      if (p && p.catch) p.catch(next);
    }
    function tick() {
      if (left <= 0) { btn.textContent = label; playing = null; return; }
      btn.textContent = label + ' · ' + left;
      left--;
      playing = { k: k, a: a, btn: btn };
      load(0);
    }
    rec.onended = tick;
    tick();
  }

  /* ---------- HTML ---------- */
  function rowHTML(k, a) {
    var inQ = has(k, a);
    var L = lang === 'ar';
    return '<div class="hifz-row" data-k="' + k + '" data-a="' + a + '">' +
      '<button class="hifz-btn hz-hide" type="button">' + (L ? 'إخفاء' : 'Hide') + '</button>' +
      '<button class="hifz-btn hz-play" type="button" dir="ltr" data-times="3">▶ ×3</button>' +
      '<button class="hifz-btn hz-play" type="button" dir="ltr" data-times="5">▶ ×5</button>' +
      '<button class="hifz-btn hz-play" type="button" dir="ltr" data-times="10">▶ ×10</button>' +
      '<button class="hifz-btn hz-add' + (inQ ? ' is-in' : '') + '" type="button">' +
      (inQ ? (L ? 'في المراجعة' : 'In review') : (L ? 'أضف للمراجعة' : 'Add to review')) + '</button>' +
      '</div>';
  }

  function homeCard() {
    var n = dueList().length, all = total(), L = lang === 'ar';
    return '<button class="q-card" type="button" data-go="#/hifz">' +
      '<span class="qc-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-x-book"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + (L ? 'التحفيظ' : 'Memorisation') + '</span>' +
      '<span class="hb-sub">' + (all
        ? (L ? (n ? num(n) + ' آية للمراجعة اليوم · ' + num(all) + ' محفوظة' : 'لا شيء للمراجعة اليوم · ' + num(all) + ' محفوظة')
             : (n ? n + ' due today · ' + all + ' memorised' : 'Nothing due today · ' + all + ' memorised'))
        : (L ? 'كرّر الآية، أخفِ الكلمات، وراجعها على جدول' : 'Repeat a verse, hide the words, review on a schedule')) +
      '</span></span><span class="hb-go">›</span></button>';
  }

  function reviewHTML() {
    var due = dueList(), all = total(), L = lang === 'ar';
    var html = '<div class="q-head"><h2>' + (L ? 'التحفيظ والمراجعة' : 'Memorisation and review') + '</h2>' +
      '<p>' + (L ? num(due.length) + ' آية مستحقة اليوم · ' + num(all) + ' في قائمتك'
                  : num(due.length) + ' due today · ' + num(all) + ' on your list') + '</p></div>';
    var later = laterList();
    if (!due.length) {
      html += '<p class="hifz-empty">' + (all
        ? (L ? 'لا شيء مستحق اليوم. قائمتك محفوظة وتظهر أدناه.' : 'Nothing due today. Your list is saved and shown below.')
        : (L ? 'لا شيء مستحق اليوم. افتح سورة، اضغط «حفظ»، ثم أضف الآيات التي تريد مراجعتها.'
             : 'Nothing due today. Open a surah, tap “Memorise”, then add the verses you want to review.')) + '</p>';
    } else {
      html += '<ul class="hifz-list">';
      due.forEach(function (it) {
        var name = surahName(it.k);
        html += '<li class="hifz-item" data-k="' + it.k + '" data-a="' + it.a + '">' +
          '<span class="hi-txt"><b>' + name + '</b> · ' + (L ? 'آية ' : 'verse ') + num(it.a) + '</span>' +
          '<button class="hifz-btn hz-open" type="button">' + (L ? 'راجعها' : 'Review') + '</button>' +
          '<button class="hifz-btn hz-done" type="button">' + (L ? 'راجعتها' : 'Reviewed') + '</button>' +
          '</li>';
      });
      html += '</ul>';
    }
    if (later.length) {
      var tmr = addDays(1);
      html += '<h3 class="hifz-sub">' + (L ? 'في قائمتك' : 'On your list') + '</h3><ul class="hifz-list hifz-later">';
      later.forEach(function (it) {
        var when = it.due === tmr ? (L ? 'غدًا' : 'tomorrow') : num(it.due);
        html += '<li class="hifz-item" data-k="' + it.k + '" data-a="' + it.a + '">' +
          '<span class="hi-txt"><b>' + surahName(it.k) + '</b> · ' + (L ? 'آية ' : 'verse ') + num(it.a) +
          ' <span class="hi-when">' + (L ? 'المراجعة: ' : 'next: ') + when + '</span></span>' +
          '<button class="hifz-btn hz-open" type="button">' + (L ? 'افتحها' : 'Open') + '</button>' +
          '</li>';
      });
      html += '</ul>';
    }
    return html;
  }

  function surahName(k) {
    var s = null, i;
    if (window.MK_Q && window.MK_Q[k] && window.MK_Q[k].name) s = window.MK_Q[k].name;
    if (!s && window.MK_QURAN && window.MK_QURAN.surahs) {
      for (i = 0; i < window.MK_QURAN.surahs.length; i++) {
        if (window.MK_QURAN.surahs[i].n === k) { s = { ar: window.MK_QURAN.surahs[i].ar, en: window.MK_QURAN.surahs[i].en }; break; }
      }
    }
    if (s) return s[lang] || s.ar;
    return '—';
  }

  function num(n) {
    if (lang !== 'ar') return String(n);
    return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; });
  }

  /* ---------- الربط ---------- */
  function bind(scope) {
    var root = scope || document;
    Array.prototype.forEach.call(root.querySelectorAll('.hifz-row'), function (row) {
      if (row.getAttribute('data-bound')) return;
      row.setAttribute('data-bound', '1');
      var k = +row.getAttribute('data-k'), a = +row.getAttribute('data-a');
      var ayah = row.parentNode;
      row.addEventListener('click', function (ev) {
        var b = ev.target.closest('.hifz-btn');
        if (!b) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (b.classList.contains('hz-hide')) {
          var hidden = ayah.classList.toggle('is-hidden');
          b.textContent = hidden ? (lang === 'ar' ? 'إظهار' : 'Show') : (lang === 'ar' ? 'إخفاء' : 'Hide');
          if (hidden) { ayah.setAttribute('aria-label', lang === 'ar' ? 'آية مخفية' : 'verse hidden'); }
        } else if (b.classList.contains('hz-play')) {
          if (playing && playing.btn === b) { stop(); return; }
          repeat(k, a, +b.getAttribute('data-times'), b);
        } else if (b.classList.contains('hz-add')) {
          if (has(k, a)) { drop(k, a); b.classList.remove('is-in'); b.textContent = lang === 'ar' ? 'أضف للمراجعة' : 'Add to review'; }
          else { add(k, a); b.classList.add('is-in'); b.textContent = lang === 'ar' ? 'في المراجعة' : 'In review'; }
        }
      });
    });

    Array.prototype.forEach.call(root.querySelectorAll('.hifz-item'), function (li) {
      if (li.getAttribute('data-bound')) return;
      li.setAttribute('data-bound', '1');
      var k = +li.getAttribute('data-k'), a = +li.getAttribute('data-a');
      li.addEventListener('click', function (ev) {
        var b = ev.target.closest('.hifz-btn');
        if (!b) return;
        if (b.classList.contains('hz-open')) {
          sessionStorage.setItem('mk-hifz-open', k + ':' + a);
          location.hash = '#/q/' + k + '/' + a;
        } else if (b.classList.contains('hz-done')) {
          reviewed(k, a);
          li.classList.add('is-done');
          b.textContent = lang === 'ar' ? 'تم' : 'Done';
          var head = document.querySelector('.q-head p');
          if (head) {
            var dn = dueList().length, tn = total();
            head.textContent = lang === 'ar'
              ? num(dn) + ' آية مستحقة اليوم · ' + num(tn) + ' في قائمتك'
              : dn + ' due today · ' + tn + ' on your list';
          }
        }
      });
    });
  }

  window.MK_HIFZ = {
    rowHTML: rowHTML,
    homeCard: homeCard,
    reviewHTML: reviewHTML,
    bind: bind,
    dueCount: function () { return dueList().length; },
    total: total,
    setLang: function (l) { lang = l === 'en' ? 'en' : 'ar'; },
    stop: stop
  };
})();
