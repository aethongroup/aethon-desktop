import io
p = 'app.js'
s = io.open(p, encoding='utf-8').read()
old = """    var cur = currentRoute();
    if (cur.story) {
      var keep = state.idx;
      renderStory(cur.story, keep >= 0 ? keep : 0);
    } else route();"""
new = """    /* re-render the screen we are on, in the new language. route() resolves the
       story through ensureStory: the index entry carries no scenes, so handing it
       straight to renderStory threw and the page stayed in the old language. */
    route();"""
assert old in s, 'setLang anchor missing'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('setLang now re-routes; language switch on a story screen no longer throws')
