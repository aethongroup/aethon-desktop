/* نور — mushaf pages. Every page ships inside the app; nothing is fetched at runtime. */
(function () {
  'use strict';
  var PAGES = 604, CHUNK = 50, loaded = {}, queue = null;

  function isAr() { return (document.documentElement.lang || 'ar') !== 'en'; }
  function t(ar, en) { return isAr() ? ar : en; }
  function num(n) {
    var s = String(n);
    return isAr() ? s.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }) : s;
  }
  function chunkOf(p) { return Math.floor((p - 1) / CHUNK) + 1; }
  function chunkName(n) { return 'data/mushaf/p-' + (n < 10 ? '0' + n : n) + '.js'; }

  var RULES = [
    ['n', 'المد الطبيعي', 'Normal madd'],
    ['p', 'المد الجائز', 'Permissible madd'],
    ['o', 'المد الواجب', 'Obligatory madd'],
    ['m', 'المد اللازم', 'Necessary madd'],
    ['g', 'الغنة', 'Ghunnah'],
    ['f', 'الإخفاء', 'Ikhfa'],
    ['c', 'الإخفاء الشفوي', 'Ikhfa shafawi'],
    ['i', 'الإقلاب', 'Iqlab'],
    ['a', 'الإدغام بغنة', 'Idgham with ghunnah'],
    ['u', 'الإدغام بغير غنة', 'Idgham without ghunnah'],
    ['w', 'الإدغام الشفوي', 'Idgham shafawi'],
    ['d', 'الإدغام المتجانسان', 'Idgham mutajanisayn'],
    ['b', 'الإدغام المتقاربان', 'Idgham mutaqaribayn'],
    ['q', 'القلقلة', 'Qalqalah'],
    ['h', 'همزة الوصل', 'Hamzat al-wasl'],
    ['l', 'لام الشمسية', 'Lam shamsiyyah'],
    ['s', 'حرف لا يُنطق', 'Silent']
  ];

  function ensureChunk(n, cb) {
    if (loaded[n] || (window.MK_M && window.MK_M[(n - 1) * CHUNK + 1])) { loaded[n] = 1; return cb(null); }
    var s = document.createElement('script');
    s.src = chunkName(n);
    s.onload = function () { loaded[n] = 1; cb(null); };
    s.onerror = function () { cb('load'); };
    document.head.appendChild(s);
  }
  function ensureBasmala(cb) {
    if (window.MK_M_BASMALA) return cb(null);
    var s = document.createElement('script');
    s.src = 'data/mushaf/basmala.js';
    s.onload = function () { cb(null); };
    s.onerror = function () { cb('load'); };
    document.head.appendChild(s);
  }

  function pageFromHash() {
    var m = /#\/mushaf(?:\/(\d+))?/.exec(location.hash);
    var p = m && m[1] ? parseInt(m[1], 10) : 1;
    if (!(p >= 1 && p <= PAGES)) p = 1;
    return p;
  }

  function segs(list) {
    var out = '';
    for (var i = 0; i < list.length; i++) {
      var r = list[i][0], txt = list[i][1];
      out += r ? '<span class="tj" data-r="' + r + '">' + txt + '</span>' : txt;
    }
    return out;
  }

  function frameHTML(page) {
    var d = window.MK_M && window.MK_M[page];
    if (!d) return '<p class="pr-load">' + t('تعذّر تحميل الصفحة.', 'Could not load this page.') + '</p>';
    var heads = {};
    (d.h || []).forEach(function (x) { heads[x[0]] = { s: x[1], name: x[2] }; });
    var lines = {};
    (d.l || []).forEach(function (x) { lines[x[0]] = x[1]; });

    var body = '', last = 0, i;
    for (i = 1; i <= 15; i++) if (lines[i]) last = i;

    for (i = 1; i <= 15; i++) {
      if (heads[i]) {
        body += '<div class="mp-hdr" style="grid-row:' + i + '"><span>' + heads[i].name + '</span></div>';
        var firstVerse = 99;
        for (var k = i + 1; k <= 15; k++) if (lines[k]) { firstVerse = k; break; }
        if (firstVerse > i + 1 && heads[i].s !== 1 && heads[i].s !== 9 && window.MK_M_BASMALA) {
          body += '<div class="mp-line mp-basmala" style="grid-row:' + (i + 1) + '">' + segs(window.MK_M_BASMALA) + '</div>';
        }
        continue;
      }
      if (!lines[i]) continue;
      var words = 1, q;
      for (q = 0; q < lines[i].length; q++) if (lines[i][q][1].indexOf(' ') >= 0) words++;
      body += '<div class="mp-line' + (i === last ? ' is-last' : '') + (words <= 5 ? ' sparse' : '') + '" style="grid-row:' + i + '">' + segs(lines[i]) + '</div>';
    }

    var surahChips = (d.h || []).map(function (x) { return '<span class="mp-surah">' + x[2] + '</span>'; }).join('');
    if (!surahChips) {
      var nm = (window.MK_Q && window.MK_Q[parseInt(String((d.l[0] || [0, []])[1] && '1'), 10)]);
      surahChips = '';
    }
    return '<div class="mp-frame"><div class="mp-head"><span class="mp-pg">' + num(page) + '</span></div>' +
      '<div class="mp-lines">' + body + '</div></div>';
  }

  function draw(page) {
    var main = document.getElementById('main');
    var d = window.MK_M && window.MK_M[page];
    if (!d) { main.innerHTML = '<p class="pr-load">' + t('تعذّر تحميل الصفحة.', 'Could not load this page.') + '</p>'; return; }
    main.innerHTML =
      '<div class="mp-wrap">' +
      '<div class="mp-bar"><button class="btn btn-secondary" type="button" data-mp="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>' + t('السابقة', 'Previous') + '</button>' +
      '<span class="mp-pos">' + t('صفحة', 'Page') + ' ' + num(page) + ' / ' + num(PAGES) + (d.j ? ' · ' + t('الجزء ', 'Juz ') + num(d.j) : '') + '</span>' +
      '<button class="btn btn-secondary" type="button" data-mp="' + (page + 1) + '"' + (page >= PAGES ? ' disabled' : '') + '>' + t('التالية', 'Next') + '</button></div>' +
      '<div class="mp-stage" id="mpStage"><div class="mp-layer" id="mpCur">' + frameHTML(page) + '</div>' +
      '<div class="mp-layer is-next" id="mpAux" hidden></div></div>' +
      '<details class="mp-legend"><summary>' + t('مفتاح ألوان التجويد', 'Tajweed key') + '</summary><ul>' +
      RULES.map(function (r) { return '<li><i class="sw" data-r="' + r[0] + '"></i><span>' + t(r[1], r[2]) + '</span></li>'; }).join('') +
      '</ul><p class="mp-note">' + t('التلوين من طبعة التجويد المنشورة، لا من اجتهاد. ٦٣ آية لا تحمل أي حكم فلا تُلوَّن.', 'Colours come from the published tajweed edition, not from judgement. 63 verses carry no rule and stay plain.') + '</p></details>' +
      '<div class="mp-foot"><label class="mp-jump">' + t('اذهب إلى صفحة', 'Go to page') +
      ' <input id="mpJump" type="number" min="1" max="' + PAGES + '" inputmode="numeric" value="' + page + '"></label>' +
      '<p class="mp-src">' + t('نص الصفحات وعلامات التجويد من طبعة القرآن المجوَّد المنشورة عبر AlQuran Cloud وQuran.com. مواضع الأسطر من مصحف المدينة ١٤٢١هـ، ١٥ سطرًا، وهو مصدر واحد. بطاقات القصص تستخدم نص تنزيل، فقد تختلف رسمًا في حروف قليلة. كل الصفحات محفوظة داخل التطبيق وتعمل بلا اتصال.',
        'Page text and tajweed marks come from the published tajweed edition served by AlQuran Cloud and Quran.com. Line positions come from the Madinah mushaf (1421H, 15 lines) and are single-sourced. Story cards use the Tanzil text, so a few letterforms differ. Every page is stored inside the app and works offline.') + '</p></div>' +
      '</div>';

    document.title = t('نور — المصحف', 'Nur — Mushaf');
    main.querySelectorAll('[data-mp]').forEach(function (b) {
      b.addEventListener('click', function () { go(parseInt(b.getAttribute('data-mp'), 10)); });
    });
    bindSwipe(page);
    var j = document.getElementById('mpJump');
    if (j) j.addEventListener('change', function () {
      var v = parseInt(j.value, 10);
      if (v >= 1 && v <= PAGES) go(v);
    });
  }

  /* Turning a page follows the book, not the carousel: in an Arabic mushaf the next page is the one
     you reach by pulling the sheet towards you from the left edge, so a rightward drag advances. */
  var THRESH = 64;
  function bindSwipe(page) {
    var stage = document.getElementById('mpStage');
    var cur = document.getElementById('mpCur');
    var aux = document.getElementById('mpAux');
    if (!stage || !cur || !aux) return;
    var startX = null, startY = 0, dx = 0, dir = 0, w = 0, locked = false;
    var nextP = page + 1, prevP = page - 1;
    function prep(d) {
      var p = d > 0 ? nextP : prevP;
      if (p < 1 || p > PAGES) return false;
      aux.innerHTML = frameHTML(p);
      aux.hidden = false;
      aux.style.transform = '';
      return true;
    }
    function move() {
      cur.style.transform = 'translate3d(' + dx + 'px,0,0)';
      aux.style.transform = 'translate3d(' + (dir > 0 ? -w + dx : w + dx) + 'px,0,0)';
    }
    function settle(to) {
      var dur = 240;
      cur.style.transition = 'transform ' + dur + 'ms cubic-bezier(.22,.61,.36,1)';
      aux.style.transition = cur.style.transition;
      cur.style.transform = 'translate3d(' + to + 'px,0,0)';
      aux.style.transform = 'translate3d(' + (dir > 0 ? -w + to : w + to) + 'px,0,0)';
      setTimeout(function () {
        if (to !== 0 && dir !== 0) { go(dir > 0 ? nextP : prevP); return; }
        cur.style.transition = ''; aux.style.transition = '';
        aux.hidden = true; aux.innerHTML = ''; aux.style.transform = '';
        cur.style.transform = '';
      }, dur + 20);
    }
    stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest('[data-mp],input,button')) return;
      startX = e.clientX; startY = e.clientY; dx = 0; dir = 0; locked = false;
      w = stage.getBoundingClientRect().width;
      cur.style.transition = '';
    });
    stage.addEventListener('pointermove', function (e) {
      if (startX === null) return;
      var mx = e.clientX - startX, my = e.clientY - startY;
      if (!locked) {
        if (Math.abs(mx) < 10 || Math.abs(my) > Math.abs(mx)) return;
        dir = mx > 0 ? 1 : -1;
        if (!prep(dir)) { dir = 0; startX = null; return; }
        locked = true;
        stage.classList.add('is-dragging');
        try { stage.setPointerCapture(e.pointerId); } catch (err) { }
      }
      dx = mx;
      if ((dir > 0 && dx > w) || (dir < 0 && dx < -w)) dx = dir > 0 ? w : -w;
      move();
    });
    function end() {
      if (startX === null) return;
      var done = locked && Math.abs(dx) > THRESH;
      startX = null;
      stage.classList.remove('is-dragging');
      if (!locked) return;
      settle(done ? (dir > 0 ? w : -w) : 0);
    }
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
  }

  function go(p) {
    if (p < 1 || p > PAGES) return;
    location.hash = '#/mushaf/' + p;
  }

  function render() {
    var page = pageFromHash();
    var main = document.getElementById('main');
    main.innerHTML = '<p class="pr-load">' + t('جارٍ فتح المصحف…', 'Opening the mushaf…') + '</p>';
    ensureChunk(chunkOf(page), function (e1) {
      ensureBasmala(function () {
        if (e1) { main.innerHTML = '<p class="pr-load">' + t('تعذّر تحميل الصفحة.', 'Could not load this page.') + '</p>'; return; }
        draw(page);
        if (!queue) {
          queue = 1;
          document.addEventListener('keydown', function (ev) {
            if (!/^#\/mushaf/.test(location.hash)) return;
            if (ev.key === 'ArrowLeft') go(pageFromHash() + (document.dir === 'rtl' ? -1 : 1));
            if (ev.key === 'ArrowRight') go(pageFromHash() + (document.dir === 'rtl' ? 1 : -1));
          });
        }
      });
    });
  }

  function homeCard() {
    return '<button class="q-card" type="button" data-go="#/mushaf">' +
      '<span class="qc-ic"><svg class="ic ic-md ic-x-paper" aria-hidden="true"><use href="#i-x-page"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + t('المصحف', 'Mushaf') + '</span>' +
      '<span class="hb-sub">' + t('٦٠٤ صفحات كما في المصحف، بألوان التجويد، بلا اتصال', '604 pages as printed, with tajweed colours, offline') + '</span></span>' +
      '<span class="hb-go">›</span></button>';
  }

  window.MK_MUSHAFUI = { render: render, homeCard: homeCard, go: go };
})();
