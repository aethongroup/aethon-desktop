p = '/tmp/merge/flow58.mjs'
s = open(p).read()
old = "ok('world listed on the Browser start page', inBrowser);"
new = ("const startTxt = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); "
       "return w ? w.innerText.replace(/\\s+/g,' ').slice(0,300) : '(none)'; });\n"
       "ok('world listed on the Browser start page', inBrowser, startTxt);")
if old in s:
    s = s.replace(old, new, 1)
    open(p, 'w').write(s)
    print('patched')
else:
    print('already patched or missing')
