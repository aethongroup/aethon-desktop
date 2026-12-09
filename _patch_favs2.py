import io
p = 'app.js'
s = io.open(p, encoding='utf-8').read()

# a counted phrase that is right for 1, 2, 3-10 and 11+
old = """  function favStar(k, a, ref, cls) {"""
new = """  function favCount(n) {
    var ar = state.lang === 'ar';
    if (ar) {
      if (n === 1) return 'آية واحدة';
      if (n === 2) return 'آيتان';
      if (n <= 10) return num(n) + ' آيات';
      return num(n) + ' آية';
    }
    return num(n) + (n === 1 ? ' saved verse' : ' saved verses');
  }
  function favStar(k, a, ref, cls) {"""
assert old in s
s = s.replace(old, new, 1)

old = """      '<span class="hb-sub">' + (state.favs.length
        ? num(state.favs.length) + (state.lang === 'ar' ? ' آية حفظتها' : ' saved verses')
        : (state.lang === 'ar' ? 'اضغط النجمة عند أي آية لتحفظها هنا' : 'Tap the star on any verse to keep it here')) + '</span></span>' +"""
new = """      '<span class="hb-sub">' + (state.favs.length
        ? favCount(state.favs.length) + (state.lang === 'ar' ? ' في المفضلة' : '')
        : (state.lang === 'ar' ? 'اضغط النجمة عند أي آية لتحفظها هنا' : 'Tap the star on any verse to keep it here')) + '</span></span>' +"""
assert old in s
s = s.replace(old, new, 1)

old = """      (state.favs.length ? num(state.favs.length) + (ar ? ' آية' : ' verses') : (ar ? 'فارغة' : 'empty')) + '</span></div>';"""
new = """      (state.favs.length ? favCount(state.favs.length) : (ar ? 'فارغة' : 'empty')) + '</span></div>';"""
assert old in s
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('counted phrase fixed for 1 / 2 / 3-10 / 11+')
