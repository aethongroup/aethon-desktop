import io
p = 'app.js'
s = io.open(p, encoding='utf-8').read()
old = """      reciterName() + '</span></button></div></header>';"""
new = """      reciterName() + '</span></button>' +
      '<button class="mini-btn" type="button" id="fsBtn">' + fsLabel() + '</button></div></header>';"""
assert old in s, 'anchor missing'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('story screen: text-size control added')
