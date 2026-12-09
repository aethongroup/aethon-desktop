p = 'package.json'
s = open(p).read()
s = s.replace('"version": "5.101"', '"version": "5.102"')
open(p, 'w').write(s)
p = 'public/index.html'
s = open(p).read()
s = s.replace('app.js?v=5101', 'app.js?v=5102').replace('aethon-splash.js?v=54', 'aethon-splash.js?v=55')
open(p, 'w').write(s)
print('bumped 5.102')
