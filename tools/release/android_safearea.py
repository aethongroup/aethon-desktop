import sys, glob, os
from PIL import Image
import numpy as np
APP=(9,13,23); BAR=(6,7,13); TOL=8
def frac(a,c):
    return float((np.abs(a.astype(int)-np.array(c)).max(axis=1)<=TOL).mean())
def bounds(p):
    im=np.asarray(Image.open(p).convert('RGB')); H=im.shape[0]
    rows=[frac(im[y],APP) for y in range(H)]
    top=next((y for y in range(H) if rows[y]>0.5), None)
    bot=next((y for y in range(H-1,-1,-1) if rows[y]>0.5), None)
    return H, top, bot
bad=[]
# A shot that is not of the app cannot say anything about the app's safe area. The portrait dump is
# taken right after the shot; if it names another package, the measurement is meaningless and must
# fail here rather than be reported as a layout fault.
for dump in ('ev/after-portrait.xml',):
    if os.path.exists(dump):
        x = open(dump, encoding='utf-8', errors='replace').read()
        if 'package="app.sentrix"' not in x:
            bad.append('%s: the shot is not of app.sentrix, so the safe-area measurement means nothing' % dump)
for p in sorted(glob.glob('ev/*-portrait.png'))+sorted(glob.glob('ev/*-landscape.png')):
    H,top,bot=bounds(p)
    print('%-26s height=%d appTop=%s appBottom=%s' % (p,H,top,bot))
    if 'before' in p: continue
    if top is None or bot is None: bad.append(p+': app area not found'); continue
    if top < 40: bad.append('%s: app content starts at row %d, under the status bar' % (p,top))
    if bot > H-40: bad.append('%s: app content reaches row %d of %d, into the navigation/gesture bar' % (p,bot,H))
print('FAIL: ' + ' | '.join(bad) if bad else 'SAFE AREA PASS')
sys.exit(1 if bad else 0)
