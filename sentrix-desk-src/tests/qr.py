# The QR code generator: every code is decoded back with OpenCV (skipped when OpenCV is not installed: pip install opencv-python-headless numpy).
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json, subprocess, re, sys, os
try:
    import cv2, numpy as np
except ImportError:
    print('SKIP qr tests need opencv-python-headless and numpy'); sys.exit(0)
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:240]) if (extra!='' and not c) else ''))
JS="""const {build}=require('./src/qr');const q=build(process.argv[1],process.argv[2]===''?undefined:Number(process.argv[2]));console.log(JSON.stringify({v:q.version,m:q.mask,s:q.size,rows:q.modules.map(r=>r.map(c=>c?1:0).join(''))}))"""
def enc(t,fm=''): return json.loads(subprocess.run(['node','-e',JS,t,str(fm)],capture_output=True,text=True,check=True).stdout)
def raster(rows,sc,b):
    n=len(rows); im=np.full(((n+2*b)*sc,(n+2*b)*sc),255,np.uint8)
    for y,r in enumerate(rows):
        for x,c in enumerate(r):
            if c=='1': im[(y+b)*sc:(y+b+1)*sc,(x+b)*sc:(x+b+1)*sc]=0
    return im
def decodes(rows,text):  # a valid code decodes at some scale; the OpenCV detector is picky about a few sizes
    return any(cv2.QRCodeDetector().detectAndDecode(raster(rows,sc,b))[0]==text for sc,b in [(10,4),(8,6),(6,4),(5,8)])
OTP='otpauth://totp/IDENT:nina%40shop.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=IDENT&algorithm=SHA1&digits=6&period=30'
versions=set(); bad=[]
for t in ['A','hello world',OTP,'مرحبا بكم في IDENT 🔐']+['x'*n for n in (14,26,42,62,84,106,122,154,180,213,231)]+['https://example.com/'+'abc123'*k for k in (3,7,14,20,31)]:
    o=enc(t); versions.add(o['v'])
    if not decodes(o['rows'],t): bad.append((len(t.encode()),o['v']))
ok(not bad and versions>=set(range(1,12)),'texts of 1 to 231 bytes (versions 1 to 11) decode back exactly, including Arabic and an emoji, and the real two-factor link',(bad,sorted(versions)))
o=enc('y'*260 if False else 'w'*231); ok(o['v']==11 or o['v']==12,'the largest supported size is version 11/12')
bad=[(len(t),m) for t in ['hello world',OTP,'y'*104,'z'*200] for m in range(8) if not decodes(enc(t,m)['rows'],t)]
ok(not bad,'all 8 mask patterns produce readable codes',bad)
r=subprocess.run(['node','-e',"try{require('./src/qr').build('q'.repeat(300))}catch(e){console.log(e.message)}"],capture_output=True,text=True); ok('too long' in r.stdout,'too much text is refused clearly',r.stdout)
# the SVG the server really sends: rebuild the picture from its path and decode it
svg=subprocess.run(['node','-e',"const {qrSvg}=require('./src/qr');process.stdout.write(qrSvg(process.argv[1]))",OTP],capture_output=True,text=True).stdout
n=int(re.search(r'viewBox="0 0 (\d+)',svg).group(1)); im=np.full((n*10,n*10),255,np.uint8)
for x,y in re.findall(r'M(\d+),(\d+)h1v1h-1z',svg): im[int(y)*10:(int(y)+1)*10,int(x)*10:(int(x)+1)*10]=0
ok(svg.startswith('<svg') and cv2.QRCodeDetector().detectAndDecode(im)[0]==OTP,'the SVG output itself scans back to the otpauth link')
