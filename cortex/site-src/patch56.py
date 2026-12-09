p = '/tmp/merge/scripts/extract.mjs'
s = open(p).read()
add = ("  'Fill', 'Fit', 'Desktop', 'Small', 'Large', 'Pill', 'Side bar', 'Ring',\n"
       "  'Internet', 'Bluetooth', 'Airplane', 'Hotspot', 'Do not disturb', 'Display',\n")
anchor = "  'Slide', 'Cube', 'Fade', 'Zoom', 'Cards', 'Wave',\n"
if anchor in s and "'Ring'" not in s:
    s = s.replace(anchor, anchor + add, 1)
    open(p, 'w').write(s)
    print('added')
else:
    print('skip', anchor in s, "'Ring'" in s)
