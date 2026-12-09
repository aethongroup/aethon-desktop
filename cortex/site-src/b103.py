p = 'package.json'
s = open(p).read()
s = s.replace('"version": "5.102"', '"version": "5.103"')
open(p, 'w').write(s)
p = 'public/index.html'
s = open(p).read()
s = s.replace('app.js?v=5102', 'app.js?v=5103').replace('aethon-splash.js?v=55', 'aethon-splash.js?v=56')
open(p, 'w').write(s)
print('bumped 5.103')
