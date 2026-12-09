p = '/tmp/merge/flows59.mjs'
s = open(p).read()

old_clear = """await p.evaluateOnNewDocument(() => {
  localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1');
  for (const k of ['omni.identity', 'omni.worlds', 'omni.files', 'omni.notes', 'omni.todos', 'omni.sites', 'omni.bookmarks', 'omni.pins']) localStorage.removeItem(k);
});"""
new_clear = """await p.evaluateOnNewDocument(() => {
  localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1');
  // clear only on the first load: this hook also runs on every reload
  if (!sessionStorage.getItem('e2e.cleared')) {
    for (const k of ['omni.identity', 'omni.worlds', 'omni.files', 'omni.notes', 'omni.todos', 'omni.sites', 'omni.bookmarks', 'omni.pins']) localStorage.removeItem(k);
    sessionStorage.setItem('e2e.cleared', '1');
  }
});"""
assert old_clear in s
s = s.replace(old_clear, new_clear, 1)

s = s.replace("await typeIn('#b-addr', 'cortex://app/settings');", "await typeIn('#b-addr', 'cortex://world/aethon/genesis-plaza');")
s = s.replace("ok('browser: bookmark is listed', /settings/i.test(t), t.slice(0, 150));", "ok('browser: bookmark is listed', /plaza/i.test(t), t.slice(0, 150));")
s = s.replace("ok('browser: back returns to the previous document', /settings|start page/i.test(t), t.slice(0, 90));", "ok('browser: back returns to the previous document', /plaza|start page/i.test(t), t.slice(0, 90));")
open(p, 'w').write(s)
print('patched')
