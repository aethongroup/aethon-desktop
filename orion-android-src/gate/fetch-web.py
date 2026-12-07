"""Fetch the live ORION web into the APK's assets, and refuse anything that is
not what it claims to be.

The site answers a request for a missing file with the single-page app's own
index.html and a 200, so a plain "did it return 200" check quietly packs two
megabytes of HTML under the name of every icon. Each file is therefore checked
against the bytes it must start with, and anything that fails is dropped.
"""
import sys
import urllib.request

SITE = sys.argv[1]
DEST = sys.argv[2]

FILES = {
    'index.html': (b'<!doctype html', 200_000),
    'manifest.webmanifest': (b'{', 0),
    'sw.js': (b'const C', 0),
    'version.json': (b'{', 0),
    'icon.svg': (b'<svg', 0),
    'icon-192.png': (b'\x89PNG', 0),
    'icon-512.png': (b'\x89PNG', 0),
    # The opening screen: the page's first frame is the launch drawable's own
    # mark, so the APK must carry both files or the start is a blank window.
    'orion-open.js': (b'', 3000),
    'orion-mark.png': (b'\x89PNG', 0),
}

ok, skipped = [], []
for name, (magic, minimum) in FILES.items():
    url = SITE.rstrip('/') + '/' + name
    req = urllib.request.Request(url, headers={
        'User-Agent': ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                       '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 ORION-build'),
        'Accept': '*/*',
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = r.read()
    except Exception as exc:
        skipped.append(name + ' (' + str(exc) + ')')
        continue
    if not body.startswith(magic) or len(body) < minimum:
        skipped.append(name + ' (not the file it claims to be: '
                       + str(len(body)) + ' bytes, starts ' + repr(body[:20]) + ')')
        continue
    with open(DEST + '/' + name, 'wb') as f:
        f.write(body)
    ok.append(name + ' (' + str(len(body)) + ' bytes)')

print('took from the site:')
for line in ok:
    print('  ' + line)
if skipped:
    print('left out:')
    for line in skipped:
        print('  ' + line)

if not any(line.startswith('index.html ') for line in ok):
    raise SystemExit('FAIL: the site did not serve a real index.html')
