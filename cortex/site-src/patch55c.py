p = '/tmp/merge/scripts/extract.mjs'
s = open(p).read()
add = "  'Bottom', 'Top', 'Vertical', 'Horizontal pages', 'Off', 'Different on each page', 'My choice per page', 'Slideshow',\n"
anchor = "  'All apps on home', 'Only my picked apps', 'Drawer only',\n"
if anchor in s and "'Slideshow'" not in s:
    s = s.replace(anchor, anchor + add, 1)
    open(p, 'w').write(s)
    print('added')
else:
    print('skip or already there')
