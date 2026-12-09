import io, re

# 1) prayer-ui.js: expose today's times for the saved city
p = 'prayer-ui.js'
s = io.open(p, encoding='utf-8').read()
if 'today: function' not in s:
    old = "  window.MK_PRAYERUI = { render: render, homeCard: homeCard, next: function () { return nextPrayer(load(), new Date()); },"
    new = ("  window.MK_PRAYERUI = { render: render, homeCard: homeCard, next: function () { return nextPrayer(load(), new Date()); },\n"
           "    today: function () {\n"
           "      var st = load(), c = cityById(st.city), now = new Date(), d = dayTimes(c, st.method, now, 0);\n"
           "      return { cityId: c.id, city: (isAr() ? c.ar : c.en), fajr: d.min.fajr, sunrise: d.min.sunrise,\n"
           "        dhuhr: d.min.dhuhr, asr: d.min.asr, maghrib: d.min.maghrib, isha: d.min.isha, now: d.now };\n"
           "    },")
    assert s.count(old) == 1
    s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8').write(s)

# 2) index.html
p = 'index.html'
s = io.open(p, encoding='utf-8').read()
if 'ramadan-ui.js' not in s:
    s = s.replace('<script src="adhkar-ui.js" defer></script>',
                  '<script src="adhkar-ui.js" defer></script>\n<script src="ramadan-ui.js" defer></script>')
io.open(p, 'w', encoding='utf-8').write(s)

# 3) app.js route + home card
p = 'app.js'
s = io.open(p, encoding='utf-8').read()
if 'MK_RAMADANUI' not in s:
    anchor = "    else if (/^#\\/adhkar/.test(location.hash))"
    line = ("    else if (/^#\\/ramadan/.test(location.hash)) { state.story = null; $('#player').hidden = true; "
            "document.body.classList.remove('has-player'); if (window.MK_RAMADANUI) window.MK_RAMADANUI.render(); }\n")
    assert s.count(anchor) == 1
    s = s.replace(anchor, line + anchor)
    hc = "    if (window.MK_ADHKARUI) html += window.MK_ADHKARUI.homeCard();\n"
    assert s.count(hc) == 1
    s = s.replace(hc, hc + "    if (window.MK_RAMADANUI) html += window.MK_RAMADANUI.homeCard();\n")
io.open(p, 'w', encoding='utf-8').write(s)

# 4) sw.js
p = 'sw.js'
s = io.open(p, encoding='utf-8').read()
s = re.sub(r"const VERSION = 'mk-v\d+';", "const VERSION = 'mk-v9';", s)
if 'ramadan-ui.js' not in s:
    s = s.replace("  'adhkar-ui.js',\n", "  'adhkar-ui.js',\n  'ramadan-ui.js',\n")
io.open(p, 'w', encoding='utf-8').write(s)

# 5) css
css = """
/* ---------- ramadan ---------- */
.rm-next{margin-top:10px}
.rm-track{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:14px;margin:8px 0 12px}
.rm-tr-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:10px}
.rm-tr-head b{font-size:14.5px}
.rm-tr-head span{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
.rm-grid{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}
.rm-day{aspect-ratio:1/1;display:grid;place-items:center;border-radius:10px;border:1px solid var(--line);background:var(--card-2);color:var(--ink-2);font:600 12.5px/1 var(--font-ui);cursor:pointer;font-variant-numeric:tabular-nums}
.rm-day.is-on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.rm-day.is-future{opacity:.35;cursor:default}
"""
s = io.open('app.css', encoding='utf-8').read()
if '/* ---------- ramadan ---------- */' not in s:
    s += css
io.open('app.css', 'w', encoding='utf-8').write(s)
print('ramadan patched')
