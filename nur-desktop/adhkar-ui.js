/* نور — adhkar screen. Text and references come from data/adhkar.js unchanged. */
(function () {
  var TABS = [
    { id: 'morning', ar: 'الصباح', en: 'Morning' },
    { id: 'evening', ar: 'المساء', en: 'Evening' },
    { id: 'prayer', ar: 'بعد الصلاة', en: 'After prayer' },
    { id: 'sleep', ar: 'النوم', en: 'Sleep' },
    { id: 'dua', ar: 'أدعية', en: 'Duas' }
  ];
  function isAr() { return (document.documentElement.lang || 'ar') !== 'en'; }
  function t(ar, en) { return isAr() ? ar : en; }
  function num(n) { var s = String(n); return isAr() ? s.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }) : s; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  function load() {
    try { var o = JSON.parse(localStorage.getItem('mk-adhkar') || 'null'); if (o && o.d === today()) return o.c || {}; } catch (e) { }
    return {};
  }
  function save(c) { try { localStorage.setItem('mk-adhkar', JSON.stringify({ d: today(), c: c })); } catch (e) { } }

  function itemsFor(cat) {
    var cats = window.MK_ADHKAR.cats, shared = [], own = [];
    cats.forEach(function (c) {
      if (c.id === 'both') shared = c.items;
      if (c.id === cat) own = c.items;
    });
    if (cat === 'morning' || cat === 'evening') return shared.concat(own);
    return own;
  }

  var cur = 'morning';

  function render() {
    var d = window.MK_ADHKAR;
    if (!d) { document.getElementById('main').innerHTML = '<p class="pr-load">…</p>'; return; }
    if (!TABS.some(function (x) { return x.id === cur; })) cur = 'morning';
    var items = itemsFor(cur), counts = load();
    var done = 0;
    items.forEach(function (it, i) {
      var k = cur + i, need = it.c > 1 ? it.c : 1;
      if ((counts[k] || 0) >= need) done++;
    });
    var html = '<div class="q-head ad-head"><h2>' + t('الأذكار', 'Adhkar') + '</h2>' +
      '<p>' + t('حصن المسلم · النص والمرجع كما وردا في المصدر', 'Hisn al-Muslim · text and reference as published') + '</p>' +
      '<p class="ad-prog">' + num(done) + ' / ' + num(items.length) + ' ' + t('مكتمل اليوم', 'done today') + '</p></div>';
    html += '<div class="q-tabs ad-tabs">' + TABS.map(function (x) {
      return '<button class="mini-btn' + (x.id === cur ? ' is-on' : '') + '" type="button" data-adtab="' + x.id + '">' + t(x.ar, x.en) + '</button>';
    }).join('') + '</div><ul class="ad-list">';
    items.forEach(function (it, i) {
      var k = cur + i, need = it.c > 1 ? it.c : 1, got = counts[k] || 0, isDone = got >= need;
      html += '<li class="ad-item' + (isDone ? ' is-done' : '') + '" data-ad="' + i + '">' +
        '<p class="ad-txt"></p>' +
        (it.sub && !isAr() ? '<span class="ad-sub">' + it.sub + '</span>' : '') +
        '<div class="ad-foot">' +
        (need > 1 ? '<button class="ad-cnt" type="button" data-adcount="' + i + '" aria-label="' + t('عدّ', 'count') + '">' + num(got) + ' / ' + num(need) + '</button>' : '<span class="ad-cnt is-single">' + t('مرة', 'once') + '</span>') +
        '<span class="ad-src"></span></div></li>';
    });
    html += '</ul>';
    document.getElementById('main').innerHTML = html;
    var lis = document.querySelectorAll('.ad-item');
    for (var i = 0; i < lis.length; i++) {
      lis[i].querySelector('.ad-txt').textContent = items[i].t;
      lis[i].querySelector('.ad-src').textContent = items[i].s || '';
    }
    document.title = t('الأذكار — نور', 'Adhkar — Nur');
  }

  document.addEventListener('click', function (e) {
    var tab = e.target.closest('[data-adtab]');
    if (tab) { cur = tab.getAttribute('data-adtab'); render(); window.scrollTo(0, 0); return; }
    var c = e.target.closest('[data-adcount]');
    var card = c ? c.closest('.ad-item') : e.target.closest('.ad-item');
    if (!card || !window.MK_ADHKAR) return;
    var i = +card.getAttribute('data-ad');
    var it = itemsFor(cur)[i];
    if (!it) return;
    var need = it.c > 1 ? it.c : 1, counts = load(), k = cur + i;
    if ((counts[k] || 0) >= need) { counts[k] = 0; } else { counts[k] = (counts[k] || 0) + 1; }
    save(counts);
    render();
  });

  function homeCard() {
    return '<button class="hadith-banner ad-card" type="button" data-go="#/adhkar">' +
      '<span class="hb-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-x-beads"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + t('الأذكار', 'Adhkar') + '</span>' +
      '<span class="hb-sub">' + t('الصباح والمساء وبعد الصلاة والنوم', 'Morning, evening, after prayer, sleep') + '</span></span>' +
      '<span class="hb-go">›</span></button>';
  }

  window.MK_ADHKARUI = { render: render, homeCard: homeCard, setCat: function (c) { cur = c; } };
})();
