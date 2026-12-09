import io

# ---------------- index.html: share glyph ----------------
p = 'index.html'
h = io.open(p, encoding='utf-8').read()
if 'id="i-share"' not in h:
    i = h.index('<symbol id="i-check"')
    j = h.index('</symbol>', i) + len('</symbol>')
    sym = '<symbol id="i-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15.5V4.5"/><path d="M8.2 8.3 12 4.5l3.8 3.8"/><path d="M5.5 13.5v5.2h13v-5.2"/></symbol>'
    h = h[:j] + sym + h[j:]
    io.open(p, 'w', encoding='utf-8').write(h)
    print('sprite: i-share added')

# ---------------- app.css ----------------
p = 'app.css'
c = io.open(p, encoding='utf-8').read()
if 'verse image' not in c:
    c = c.rstrip() + """

/* ---------- verse image ---------- */
.q-fav.js-share{font-size:0}
.q-fav.js-share .ic{width:17px;height:17px}
"""
    io.open(p, 'w', encoding='utf-8').write(c)
    print('css: share button sizing')

# ---------------- app.js ----------------
p = 'app.js'
s = io.open(p, encoding='utf-8').read()

# 1. the renderer, after favStar
old = """  /* ---------- storage ---------- */
  function ls(k, v) {"""
new = """  /* ---------- a verse as an image ---------- */
  function verseImage(k, a, txt, ref) {
    var W = 1080, H = 1350, pad = 104;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#f3ead7'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#0e3b2e'; ctx.lineWidth = 6;
    ctx.strokeRect(52, 52, W - 104, H - 104);
    ctx.direction = 'rtl'; ctx.textAlign = 'center';
    ctx.fillStyle = '#0e3b2e';
    ctx.font = '66px "Amiri Quran", "Amiri", serif';
    var maxW = W - pad * 2;
    var lines = [], cur = '';
    String(txt).split(/\\s+/).forEach(function (w) {
      if (!w) return;
      var t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = t;
    });
    if (cur) lines.push(cur);
    if (lines.length > 9) lines = lines.slice(0, 9);
    var lh = 132;
    var top = H / 2 - (lines.length - 1) * lh / 2;
    lines.forEach(function (l, i) { ctx.fillText(l, W / 2, top + i * lh); });
    ctx.font = '38px "Amiri", serif';
    ctx.fillStyle = '#8a6f2e';
    ctx.fillText((ref ? ref + ' · ' : '') + num(k) + ':' + num(a), W / 2, H - 196);
    ctx.font = '52px "Amiri", serif';
    ctx.fillStyle = '#0e3b2e';
    ctx.fillText('نور', W / 2, H - 104);
    return cv;
  }
  function shareVerse(k, a, txt, ref) {
    var go = function () {
      var cv = verseImage(k, a, txt, ref);
      if (window.__nurSharePreview) return cv;
      cv.toBlob(function (blob) {
        if (!blob) return;
        var name = 'nur-' + k + '-' + a + '.png';
        try {
          var f = new File([blob], name, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) {
            navigator.share({ files: [f], title: 'نور' }).catch(function () {});
            return;
          }
        } catch (e) {}
        var url = URL.createObjectURL(blob);
        var a2 = document.createElement('a');
        a2.href = url; a2.download = name;
        document.body.appendChild(a2); a2.click();
        setTimeout(function () { URL.revokeObjectURL(url); a2.remove(); }, 4000);
      }, 'image/png');
      return cv;
    };
    var fonts = (document.fonts && document.fonts.load)
      ? Promise.all([document.fonts.load('66px "Amiri Quran"'), document.fonts.load('38px "Amiri"')]).catch(function () { })
      : Promise.resolve();
    var done = false;
    var out = null;
    fonts.then(function () { done = true; out = go(); });
    if (window.__nurSharePreview) {
      /* synchronous path for inspection: the fonts are already in the document */
      return go();
    }
    return out;
  }
  window.NUR_SHARE = shareVerse;

  /* ---------- storage ---------- */
  function ls(k, v) {"""
assert old in s
s = s.replace(old, new, 1)

# 2. buttons: Quran reader row, next to the star
old = """        favStar(n, v.a, d.name.ar, 'q-fav') +"""
new = """        favStar(n, v.a, d.name.ar, 'q-fav') +
        '<button class="q-fav js-share" type="button" data-fk="' + n + '" data-fa="' + v.a +
        '" data-fref="' + String(d.name.ar).replace(/"/g, '') + '" aria-label="' +
        (state.lang === 'ar' ? 'صورة الآية' : 'Verse image') + '">' +
        '<svg class="ic ic-xs" aria-hidden="true"><use href="#i-share"/></svg></button>' +"""
assert old in s
s = s.replace(old, new, 1)

# 3. story screen: an image button in the verse footer
old = """          favStar(a.k, a.a, surahLabel(story, a.k), 'mini-btn') +"""
new = """          favStar(a.k, a.a, surahLabel(story, a.k), 'mini-btn') +
          '<button class="mini-btn js-share" type="button" data-fk="' + a.k + '" data-fa="' + a.a +
          '" data-fref="' + String(surahLabel(story, a.k)).replace(/"/g, '') + '">' +
          (state.lang === 'ar' ? 'صورة' : 'Image') + '</button>' +"""
assert old in s
s = s.replace(old, new, 1)

# 4. the click
old = """    var fv = e.target.closest('.js-fav');"""
new = """    var sh = e.target.closest('.js-share');
    if (sh) {
      e.preventDefault();
      e.stopPropagation();
      var sk = +sh.getAttribute('data-fk'), sa = +sh.getAttribute('data-fa');
      var shost = sh.closest('.q-ayah') || sh.closest('.ayah');
      var stel = shost ? (shost.querySelector('.q-txt') || shost.querySelector('.ayah-text')) : null;
      var stxt = stel ? (stel.firstChild && stel.firstChild.nodeType === 3 ? stel.firstChild.textContent : stel.textContent) : '';
      if (stxt) shareVerse(sk, sa, stxt, sh.getAttribute('data-fref') || '');
      return;
    }
    var fv = e.target.closest('.js-fav');"""
assert old in s
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('app.js: verse image renderer + buttons wired')
