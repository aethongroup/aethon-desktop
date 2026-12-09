import io, re

# ---------------- index.html: a star for the sprite ----------------
p = 'index.html'
h = io.open(p, encoding='utf-8').read()
if 'id="i-star"' not in h:
    anchor = '<symbol id="i-check"'
    i = h.index(anchor)
    j = h.index('</symbol>', i) + len('</symbol>')
    star = '<symbol id="i-star" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.6l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 10l6-.8z"/></symbol>'
    h = h[:j] + star + h[j:]
    io.open(p, 'w', encoding='utf-8').write(h)
    print('sprite: i-star added')

# ---------------- app.css ----------------
p = 'app.css'
c = io.open(p, encoding='utf-8').read()
if 'favourites' not in c:
    c = c.rstrip() + """

/* ---------- favourites ---------- */
.q-fav{flex:none;background:none;border:0;padding:0 2px;margin-top:4px;font-size:19px;line-height:1;color:var(--muted);cursor:pointer;border-radius:8px}
.q-fav[aria-pressed="true"]{color:var(--gold)}
.js-fav[aria-pressed="true"]{color:var(--gold);border-color:color-mix(in srgb,var(--gold) 55%,var(--line))}
.fav-list{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:10px}
.fav-item{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 14px 10px}
.fav-txt{font-family:var(--font-quran);font-size:calc(21px * var(--qfs,1));line-height:2;margin:0 0 8px;color:var(--ink)}
.fav-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid var(--line-2);padding-top:8px}
.fav-ref{font-size:.76rem;font-weight:600;color:var(--muted);margin-inline-end:auto}
"""
    io.open(p, 'w', encoding='utf-8').write(c)
    print('css: favourites block added')

# ---------------- app.js ----------------
p = 'app.js'
s = io.open(p, encoding='utf-8').read()

# 1. favourites store, right after the text-size block
anchor = """  /* ---------- storage ---------- */
  function ls(k, v) {"""
fav_block = """  /* ---------- favourites (kept on the device, with the verse text) ---------- */
  function favLoad() {
    try {
      var raw = JSON.parse(ls('mk-favs') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (e) { return []; }
  }
  function favSave() {
    ls('mk-favs', JSON.stringify(state.favs));
  }
  function favHas(k, a) {
    return state.favs.some(function (f) { return f.k === k && f.a === a; });
  }
  function favToggle(k, a, txt, ref) {
    var i = -1;
    state.favs.forEach(function (f, n) { if (f.k === k && f.a === a) i = n; });
    if (i >= 0) state.favs.splice(i, 1);
    else state.favs.unshift({ k: k, a: a, ar: txt, ref: ref });
    favSave();
    $$('.js-fav').forEach(function (b) {
      if (+b.getAttribute('data-fk') === k && +b.getAttribute('data-fa') === a) {
        var on = favHas(k, a);
        b.setAttribute('aria-pressed', String(on));
        if (b.classList.contains('q-fav')) b.textContent = on ? '\\u2605' : '\\u2606';
      }
    });
    if (/^#\\/favs/.test(location.hash)) renderFavs();
  }
  function favStar(k, a, ref, cls) {
    var on = favHas(k, a);
    return '<button class="' + cls + ' js-fav" type="button" data-fk="' + k + '" data-fa="' + a +
      '" data-fref="' + String(ref || '').replace(/"/g, '') + '" aria-pressed="' + on +
      '" aria-label="' + (state.lang === 'ar' ? 'المفضلة' : 'Favourite') + '">' +
      (cls === 'q-fav' ? (on ? '\\u2605' : '\\u2606') : '\\u2605') + '</button>';
  }

  /* ---------- storage ---------- */
  function ls(k, v) {"""
assert anchor in s
s = s.replace(anchor, fav_block, 1)

# 2. load them at boot
old = """  applyFs(fsNow());"""
new = """  applyFs(fsNow());
  state.favs = favLoad();"""
assert old in s
s = s.replace(old, new, 1)

# 3. state gets the field
old = """  var state = { data: null, lang: 'ar', story: null, queue: [], idx: -1, playing: false, audioRemote: false, qtrans: false, qtab: 'surah' };"""
new = """  var state = { data: null, lang: 'ar', story: null, queue: [], idx: -1, playing: false, audioRemote: false, qtrans: false, qtab: 'surah', favs: [] };"""
assert old in s
s = s.replace(old, new, 1)

# 4. star on every verse of the Quran reader
old = """        '<span class="q-num">' + v.a + '</span>' +"""
new = """        '<span class="q-num">' + v.a + '</span>' +
        favStar(n, v.a, d.name.ar, 'q-fav') +"""
assert old in s
s = s.replace(old, new, 1)

# 5. star on every verse of a story
old = """          '<button class="mini-btn js-taf" type="button" data-i="' + i + '" aria-expanded="' + showTaf + '">' + t('tafsir') + '</button>' +"""
new = """          favStar(a.k, a.a, surahLabel(story, a.k), 'mini-btn') +
          '<button class="mini-btn js-taf" type="button" data-i="' + i + '" aria-expanded="' + showTaf + '">' + t('tafsir') + '</button>' +"""
assert old in s
s = s.replace(old, new, 1)

# 6. home card
old = """    if (window.MK_RAMADANUI) html += window.MK_RAMADANUI.homeCard();"""
new = """    if (window.MK_RAMADANUI) html += window.MK_RAMADANUI.homeCard();
    html += '<button class="q-card" type="button" data-go="#/favs">' +
      '<span class="qc-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-star"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + (state.lang === 'ar' ? 'المفضلة' : 'Favourites') + '</span>' +
      '<span class="hb-sub">' + (state.favs.length
        ? num(state.favs.length) + (state.lang === 'ar' ? ' آية حفظتها' : ' saved verses')
        : (state.lang === 'ar' ? 'اضغط النجمة عند أي آية لتحفظها هنا' : 'Tap the star on any verse to keep it here')) + '</span></span>' +
      '<span class="hb-go">›</span></button>';"""
assert old in s
s = s.replace(old, new, 1)

# 7. route
old = """    else if (/^#\\/adhkar/.test(location.hash)) {"""
new = """    else if (/^#\\/favs/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); renderFavs(); }
    else if (/^#\\/adhkar/.test(location.hash)) {"""
assert old in s
s = s.replace(old, new, 1)

# 8. the screen
old = """  /* ---------- story ---------- */
  function queueOf(story) {"""
new = """  /* ---------- favourites screen ---------- */
  function renderFavs() {
    var ar = state.lang === 'ar';
    var html = '<button class="back" type="button" data-go="#/">' +
      '<svg class="ic ic-sm ic-flip" aria-hidden="true"><use href="#i-prev"/></svg>' + t('back') + '</button>' +
      '<div class="list-head"><h2>' + (ar ? 'المفضلة' : 'Favourites') + '</h2><span>' +
      (state.favs.length ? num(state.favs.length) + (ar ? ' آية' : ' verses') : (ar ? 'فارغة' : 'empty')) + '</span></div>';
    if (!state.favs.length) {
      html += '<p class="foot" style="padding:26px 0;text-align:center">' +
        (ar ? 'لا شيء بعد. اضغط النجمة عند أي آية لتحفظها هنا.' : 'Nothing yet. Tap the star on any verse to keep it here.') + '</p>';
    } else {
      html += '<ul class="fav-list">';
      state.favs.forEach(function (f) {
        html += '<li class="fav-item"><p class="fav-txt">' + f.ar + '</p>' +
          '<div class="fav-foot"><span class="fav-ref">' + (f.ref || '') + ' · ' + num(f.k) + ':' + num(f.a) + '</span>' +
          '<button class="mini-btn" type="button" data-go="#/q/' + f.k + '/' + f.a + '">' +
          (ar ? 'اقرأ' : 'Read') + '</button>' +
          favStar(f.k, f.a, f.ref, 'mini-btn') + '</div></li>';
      });
      html += '</ul>';
    }
    $('#main').innerHTML = html;
    document.title = (ar ? 'المفضلة' : 'Favourites') + ' — نور';
  }

  /* ---------- story ---------- */
  function queueOf(story) {"""
assert old in s
s = s.replace(old, new, 1)

# 9. the click, before the verse row handler
old = """    var ay = e.target.closest('.q-ayah');"""
new = """    var fv = e.target.closest('.js-fav');
    if (fv) {
      e.preventDefault();
      e.stopPropagation();
      var fk = +fv.getAttribute('data-fk'), fa = +fv.getAttribute('data-fa');
      var host = fv.closest('.q-ayah') || fv.closest('.ayah') || fv.closest('.fav-item');
      var tel = host ? (host.querySelector('.q-txt') || host.querySelector('.ayah-text') || host.querySelector('.fav-txt')) : null;
      var ftxt = tel ? (tel.firstChild && tel.firstChild.nodeType === 3 ? tel.firstChild.textContent : tel.textContent) : '';
      if (!favHas(fk, fa) && !ftxt) return;
      favToggle(fk, fa, ftxt, fv.getAttribute('data-fref') || '');
      return;
    }
    var ay = e.target.closest('.q-ayah');"""
assert old in s
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('app.js: favourites wired (store, stars, screen, home card, route, click)')
