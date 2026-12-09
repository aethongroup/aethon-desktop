import io

# ---------------- app.css ----------------
p = 'app.css'
c = io.open(p, encoding='utf-8').read()
if 'unified search' not in c:
    c = c.rstrip() + """

/* ---------- unified search on the home screen ---------- */
.h-search{margin:0 0 14px}
.h-search .q-search{width:100%}
.s-group{font-size:.74rem;font-weight:700;letter-spacing:.06em;color:var(--gold);padding:12px 2px 4px}
"""
    io.open(p, 'w', encoding='utf-8').write(c)
    print('css: search block')

# ---------------- app.js ----------------
p = 'app.js'
s = io.open(p, encoding='utf-8').read()

old = """  function runSearch(q) {"""
new = """  /* ---------- search across the Quran and the library, on one box ---------- */
  var QSEARCH_LOADING = false;
  function withQuranIndex(cb) {
    if (window.MK_QSEARCH) { cb(); return; }
    if (QSEARCH_LOADING) return;
    QSEARCH_LOADING = true;
    var el = document.createElement('script');
    el.src = 'data/qsearch.js?v=6';
    el.onload = function () { QSEARCH_LOADING = false; cb(); };
    el.onerror = function () { QSEARCH_LOADING = false; cb(); };
    document.head.appendChild(el);
  }
  function storyForVerse(k, a) {
    var hit = null;
    (state.data.stories || []).forEach(function (s) {
      if (hit || !window.MK_META) return;
      window.MK_META.ranges(s).forEach(function (r) {
        if (!hit && r.k === k && a >= r.min && a <= r.max) hit = s;
      });
    });
    return hit;
  }
  function searchStories(nq) {
    var out = [];
    (state.data.stories || []).forEach(function (s) {
      var hay = [(s.title || {}).ar, (s.title || {}).en, (s.kicker || {}).ar, (s.kicker || {}).en].join(' ');
      if (qnorm(hay).indexOf(nq) > -1) out.push(s);
    });
    return out;
  }
  function runUnified(q) {
    var box = document.getElementById('hRes');
    if (!box) return;
    var nq = qnorm(q);
    if (nq.length < 2) { box.innerHTML = ''; return; }
    withQuranIndex(function () {
      var rows = window.MK_QSEARCH || [], hits = [], i;
      for (i = 0; i < rows.length && hits.length < 20; i++) {
        var r = rows[i], p1 = r.indexOf(':'), p2 = r.indexOf(':', p1 + 1);
        if (r.indexOf(nq, p2 + 1) > -1) hits.push([+r.slice(0, p1), +r.slice(p1 + 1, p2), r.slice(p2 + 1)]);
      }
      var stories = searchStories(nq);
      var ar = state.lang === 'ar';
      var html = '';
      if (stories.length) {
        html += '<div class="s-group">' + (ar ? 'القصص' : 'Stories') + '</div>' +
          stories.slice(0, 8).map(function (s) {
            return '<button class="q-res-item" type="button" data-go="#/s/' + s.id + '">' +
              '<span class="q-res-ref">' + (ar ? 'قصة' : 'Story') + '</span>' +
              '<span class="q-res-txt">' + L(s.title) + '</span></button>';
          }).join('');
      }
      if (hits.length) {
        html += '<div class="s-group">' + (ar ? 'الآيات' : 'Verses') + '</div>' +
          hits.map(function (h) {
            var st = storyForVerse(h[0], h[1]);
            return '<button class="q-res-item" type="button" data-go="#/q/' + h[0] + '/' + h[1] + '">' +
              '<span class="q-res-ref">' + qname(h[0]) + ' · ' + num(h[1]) +
              (st ? ' · ' + L(st.title) : '') + '</span>' +
              '<span class="q-res-txt">' + h[2].slice(0, 110) + '</span></button>';
          }).join('');
      }
      if (!html) html = '<p class="foot">' + (ar ? 'لا نتائج.' : 'No results.') + '</p>';
      box.innerHTML = html;
    });
  }

  function runSearch(q) {"""
assert old in s
s = s.replace(old, new, 1)

# the box, above the cards on the home screen
old = """    html += '<button class="q-card" type="button" data-go="#/q">' +"""
new = """    html += '<div class="h-search"><input id="hSearch" class="q-search" type="search" ' +
      'placeholder="' + (state.lang === 'ar' ? 'ابحث في القرآن والقصص' : 'Search the Quran and the stories') + '" ' +
      'aria-label="' + (state.lang === 'ar' ? 'بحث' : 'Search') + '">' +
      '<div id="hRes" class="q-res"></div></div>';
    html += '<button class="q-card" type="button" data-go="#/q">' +"""
assert old in s
s = s.replace(old, new, 1)

# typing
old = """    if (e.target && e.target.id === 'qSearch') runSearch(e.target.value);"""
new = """    if (e.target && e.target.id === 'qSearch') runSearch(e.target.value);
    if (e.target && e.target.id === 'hSearch') runUnified(e.target.value);"""
assert old in s
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('app.js: unified search (Quran index + stories) on the home screen')

# ---------------- sw.js: the index must be there with the network off ----------------
p = 'sw.js'
w = io.open(p, encoding='utf-8').read()
if 'data/qsearch.js' not in w:
    w = w.replace("  'data/index.js',", "  'data/index.js',\n  'data/qsearch.js',", 1)
    w = w.replace("const VERSION = 'mk-v30';", "const VERSION = 'mk-v31';", 1)
    io.open(p, 'w', encoding='utf-8').write(w)
    print('sw.js: data/qsearch.js precached, VERSION mk-v31')
