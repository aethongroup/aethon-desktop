p = '/tmp/merge/src/apps/search.js'
s = open(p).read()
a = "    out.querySelectorAll('[data-i]').forEach(b => b.onclick = () => openResult(r[+b.dataset.i]));"
b = "    out.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { remember(input.value); openResult(r[+b.dataset.i]); });"
a2 = "        netOut.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => window.__omni.openAddress(b.dataset.nav));"
b2 = "        netOut.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => { remember(input.value); window.__omni.openAddress(b.dataset.nav); });"
print('main found:', a in s, 'net found:', a2 in s)
s = s.replace(a, b, 1).replace(a2, b2, 1)
open(p, 'w').write(s)
