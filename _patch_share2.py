import io
p = 'app.js'
s = io.open(p, encoding='utf-8').read()
old = """    ctx.font = '88px "Amiri Quran", "Amiri", serif';
    var maxW = W - pad * 2;
    var lines = [], cur = '';
    String(txt).split(/\\s+/).forEach(function (w) {
      if (!w) return;
      var t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = t;
    });
    if (cur) lines.push(cur);
    if (lines.length > 7) lines = lines.slice(0, 7);
    var lh = 150;"""
new = """    /* the verse is never cut: shrink the type until the whole verse fits the card */
    var maxW = W - pad * 2;
    var size = 88, lines = [], lh = 150;
    for (; size >= 40; size -= 6) {
      ctx.font = size + 'px "Amiri Quran", "Amiri", serif';
      lines = [];
      var cur = '';
      String(txt).split(/\\s+/).forEach(function (w) {
        if (!w) return;
        var t = cur ? cur + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
        else cur = t;
      });
      if (cur) lines.push(cur);
      lh = Math.round(size * 1.7);
      if (lines.length * lh <= 980) break;
    }"""
assert old in s, 'image text block not found'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('image card: the verse shrinks to fit, never truncated')
