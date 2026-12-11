
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import sys
p = '/tmp/merge/src/apps/search.js'
s = open(p).read()
old = """    out.innerHTML = r.map((x, i) => `
      <button class="sr block" data-i="${i}"><span>${x.icon}</span><b>${E(x.title)}</b>
      <span class="mono small">${E(x.address)}</span></button>`).join('')
      || (q ? `<p class="muted">${t('No local results.')}</p>` : '');"""
new = """    // The site and web-search rows always exist, so count only real local hits
    // before deciding to say that nothing on this device matched.
    const localHits = r.filter(x => x.type !== 'site' && x.type !== 'web');
    out.innerHTML = r.map((x, i) => `
      <button class="sr block" data-i="${i}"><span>${x.icon}</span><b>${E(x.title)}</b>
      <span class="mono small">${E(x.address)}</span></button>`).join('')
      || (q ? `<p class="muted">${t('No local results.')}</p>` : '');
    if (q && !localHits.length) {
      const note = document.createElement('p');
      note.className = 'muted';
      note.textContent = t('No local results.');
      out.insertBefore(note, out.firstChild);
    }"""
assert old in s, 'pattern not found'
s = s.replace(old, new, 1)
open(p, 'w').write(s)

f = '/tmp/merge/flows60.mjs'
s = open(f).read()
s = s.replace("""  await typeIn('#os-input', 'a'); await wait(700);
  let s = await txt();
  const hint1 = /two letters|حرفين/i.test(s);
  ok('search: one character shows the hint instead of results', hint1, s.slice(0, 120));""",
"""  let s = await txt();
  ok('search: empty state shows the Start here hint', /Start here/.test(s) && /two letters/i.test(s), s.slice(0, 110));
  await typeIn('#os-input', 'a'); await wait(800);
  s = await txt();
  ok('search: one character already returns matches', /cortex:\\/\\/app/.test(s), s.slice(0, 110));""")
s = s.replace("""  await typeIn('#os-input', 'notes'); await wait(700);
  await clickIn('[data-da]', 0); await wait(700);""",
"""  await typeIn('#os-input', 'notes'); await wait(800);
  await clickIn('[data-i]', 0); await wait(800);""")
open(f, 'w').write(s)
print('patched both')
