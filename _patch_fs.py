import io

# ---- app.css: one setting, three steps, verse text only
p = 'app.css'
c = io.open(p, encoding='utf-8').read()
add = """
/* ---------- reader text size (one setting, three steps) ---------- */
html[data-fs="s"]{--qfs:.87}
html[data-fs="m"]{--qfs:1}
html[data-fs="l"]{--qfs:1.18}
.q-txt,.q-basmala{font-size:calc(23px * var(--qfs,1))}
html[data-fs] .ayah-text{font-size:calc(1em * var(--qfs,1))}
"""
if 'reader text size' not in c:
    c = c.rstrip() + '\n' + add
io.open(p, 'w', encoding='utf-8').write(c)

# ---- app.js
p = 'app.js'
s = io.open(p, encoding='utf-8').read()

old = """  /* ---------- storage ---------- */
  function ls(k, v) {"""
new = """  /* ---------- reader text size ---------- */
  var FS = ['s', 'm', 'l'];
  var FS_NAME = {
    ar: { s: 'صغير', m: 'عادي', l: 'كبير' },
    en: { s: 'small', m: 'normal', l: 'large' }
  };
  function fsNow() {
    var v = ls('mk-fs');
    return FS.indexOf(v) >= 0 ? v : 'm';
  }
  function fsLabel() {
    var cur = FS_NAME[state.lang] || FS_NAME.ar;
    return state.lang === 'ar' ? 'الحجم: ' + cur[fsNow()] : 'Text: ' + cur[fsNow()];
  }
  function applyFs(v) {
    try { document.documentElement.dataset.fs = v; } catch (e) {}
  }
  function cycleFs() {
    var next = FS[(FS.indexOf(fsNow()) + 1) % FS.length];
    ls('mk-fs', next);
    applyFs(next);
    var b = $('#fsBtn');
    if (b) b.textContent = fsLabel();
  }

  /* ---------- storage ---------- */
  function ls(k, v) {"""
assert old in s
s = s.replace(old, new, 1)

old2 = """  /* ---------- reciters ---------- */"""
new2 = """  applyFs(fsNow());

  /* ---------- reciters ---------- */"""
assert old2 in s
s = s.replace(old2, new2, 1)

old3 = """<button class="mini-btn" type="button" id="qTrans">' +"""
new3 = """<button class="mini-btn" type="button" id="fsBtn">' + fsLabel() + '</button>' +
      '<button class="mini-btn" type="button" id="qTrans">' +"""
assert old3 in s
s = s.replace(old3, new3, 1)

old4 = """    if (e.target.closest('#themeBtn')) { cycleTheme(); return; }"""
new4 = """    if (e.target.closest('#themeBtn')) { cycleTheme(); return; }
    if (e.target.closest('#fsBtn')) { cycleFs(); return; }"""
assert old4 in s
s = s.replace(old4, new4, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('patched app.js and app.css')
