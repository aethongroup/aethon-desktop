import io, re

# 1) index.html
p = 'index.html'
s = io.open(p, encoding='utf-8').read()
if 'adhkar-ui.js' not in s:
    s = s.replace('<script src="data/reciters.js" defer></script>',
                  '<script src="data/reciters.js" defer></script>\n<script src="data/adhkar.js" defer></script>')
    s = s.replace('<script src="app.js" defer></script>',
                  '<script src="adhkar-ui.js" defer></script>\n<script src="app.js" defer></script>')
io.open(p, 'w', encoding='utf-8').write(s)

# 2) app.js: route + home card
p = 'app.js'
s = io.open(p, encoding='utf-8').read()
anchor = "    else if (/^#\\/prayer/.test(location.hash))"
if 'MK_ADHKARUI' not in s:
    line = ("    else if (/^#\\/adhkar/.test(location.hash)) { state.story = null; $('#player').hidden = true; "
            "document.body.classList.remove('has-player'); if (window.MK_ADHKARUI) window.MK_ADHKARUI.render(); }\n")
    assert s.count(anchor) == 1, s.count(anchor)
    s = s.replace(anchor, line + anchor)
    hc = "    if (window.MK_PRAYERUI) html += window.MK_PRAYERUI.homeCard();\n"
    assert s.count(hc) == 1
    s = s.replace(hc, hc + "    if (window.MK_ADHKARUI) html += window.MK_ADHKARUI.homeCard();\n")
io.open(p, 'w', encoding='utf-8').write(s)

# 3) sw.js
p = 'sw.js'
s = io.open(p, encoding='utf-8').read()
s = re.sub(r"const VERSION = 'mk-v\d+';", "const VERSION = 'mk-v8';", s)
if 'adhkar-ui.js' not in s:
    s = s.replace("  'prayer-ui.js',\n", "  'prayer-ui.js',\n  'adhkar-ui.js',\n  'data/adhkar.js',\n")
io.open(p, 'w', encoding='utf-8').write(s)

# 4) app.css
css = """
/* ---------- adhkar ---------- */
.ad-head .ad-prog{margin-top:6px;color:var(--accent);font-size:12.5px}
.ad-tabs{flex-wrap:wrap;gap:6px;padding:2px 0 12px}
.ad-tabs .mini-btn.is-on{background:var(--accent-soft);color:var(--accent);border-color:var(--accent)}
.ad-list{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:10px}
.ad-item{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:14px 14px 12px;cursor:pointer}
.ad-item.is-done{opacity:.55}
.ad-item.is-done .ad-txt{text-decoration:none}
.ad-txt{font-family:var(--font-ar);font-size:18.5px;line-height:1.95;margin:0 0 10px;color:var(--ink);white-space:pre-wrap;word-break:break-word}
.ad-sub{display:block;font-size:11.5px;color:var(--muted);margin:-4px 0 8px}
.ad-foot{display:flex;align-items:flex-start;gap:10px;justify-content:space-between;border-top:1px solid var(--line-2);padding-top:9px}
.ad-src{font-size:11.5px;line-height:1.55;color:var(--muted);flex:1;min-width:0}
.ad-cnt{flex:none;min-width:56px;padding:7px 10px;border-radius:10px;border:1px solid var(--line);background:var(--card-2);color:var(--accent);font:600 12.5px/1 var(--font-ui);cursor:pointer;font-variant-numeric:tabular-nums}
.ad-cnt.is-single{background:transparent;border-color:transparent;color:var(--muted);font-weight:400}
.ad-item.is-done .ad-cnt{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
"""
s = io.open('app.css', encoding='utf-8').read()
if '/* ---------- adhkar ---------- */' not in s:
    s += css
io.open('app.css', 'w', encoding='utf-8').write(s)
print('patched')
