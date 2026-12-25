#!/usr/bin/env python3
"""Every script the page can ask for at runtime must be in the package.

    python3 tools/asset-scripts.py --page app/src/main/assets/app.html \
        --src ../alhayat-room/app --assets app/src/main/assets

WHY THIS EXISTS. On 2026-12-19 the published 1.5.36 could not be entered on a fresh install. The door's press
calls go("room"), go() needs the course, and the course is fetched at runtime by ensureContent() as
`<script src="content.js">`. The bundler inlines only the scripts the DOCUMENT names, and 1.5.36 had taken the
content.js tag out of index.html so the door could paint before the course. So the course stopped travelling:
the APK carried app.html and content.json, not content.js. The page asked the local server for /content.js, the
server answered every unknown path with app.html, and the script died as "Unexpected token '<'" - with the
student still standing on the door.

The fault is general: a change that makes one path independent of a dependency can cut that dependency off from
the paths that still need it. So the check is here, in the build, and not in a walk: for every `<name>.js` the
page's own code mentions as a string, the packaged page must either carry that script inlined or the assets must
carry the file. Anything else is refused before an APK exists.

Exit 0 when every script is accounted for, 1 with the list when one is not, 3 when it could not read its inputs.
"""
import argparse
import os
import re
import sys

# What counts is a script the page LOADS: an element whose src is set, or a dynamic import. A name that only
# appears in a sentence, a demo file list (workspace.js names main.js and file.js as examples for the editor) or
# a service-worker registration (the bundler turns that call into Promise.resolve()) is not a package asset and
# must not be demanded of the build.
LOADED = re.compile(r"""\.src\s*=\s*["']([A-Za-z0-9_][A-Za-z0-9_./-]*\.js)["']""")
IMPORTED = re.compile(r"""import\(\s*["']([A-Za-z0-9_][A-Za-z0-9_./-]*\.js)["']""")
SERVICE_WORKER = re.compile(r"""serviceWorker\.register\([^)]*\.js""")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--page', required=True, help='the packaged page (app.html)')
    ap.add_argument('--src', required=True, help='the page source directory the bundler read')
    ap.add_argument('--assets', required=True, help='the assets directory the package ships')
    a = ap.parse_args()

    try:
        page = open(a.page, 'r', encoding='utf-8', errors='replace').read()
    except Exception as e:
        print('COULD-NOT-RUN: the packaged page %s could not be read (%s), so what it carries is unknown' % (a.page, e))
        return 3
    if not os.path.isdir(a.src):
        print('COULD-NOT-RUN: the page source directory %s is not there' % a.src)
        return 3

    # Every script name the page's own code can ask for, and where it was named.
    wanted = {}
    for fn in sorted(os.listdir(a.src)):
        if not fn.endswith('.js'):
            continue
        try:
            body = open(os.path.join(a.src, fn), 'r', encoding='utf-8', errors='replace').read()
        except Exception:
            continue
        sw_names = set(re.findall(r"""serviceWorker\.register\(\s*["']([^"']+\.js)["']""", body))
        for rx in (LOADED, IMPORTED):
            for m in rx.finditer(body):
                name = m.group(1)
                if name.startswith('http') or '/' in name:
                    continue      # a URL or a path inside a directory is not a package asset this check owns
                if name in sw_names:
                    continue      # a service worker is registered by the page, not loaded into it as a script
                wanted.setdefault(name, set()).add(fn)

    # AND THE TAGS THE DOCUMENT ITSELF NAMES. The scan above only sees a script the page's CODE loads
    # (.src = "..." or import()). A <script src="chat.js?v=2"> in the document is inlined by the bundler
    # instead - but on 2026-12-22 the bundler inlined seven names from a list and chat.js was not one of them,
    # so the packaged page asked its own server for a script the APK did not carry and the chat section never
    # ran. Nothing here looked, because a document tag was assumed to be the bundler's business. It is checked
    # here now: whatever the packaged page asks for by name, the package must carry.
    for ref in re.findall(r'<script[^>]+src="([^"]+)"[^>]*>', page):
        name = ref.split('?')[0]
        if name.startswith('http') or '/' in name:
            continue
        wanted.setdefault(name, set()).add('the packaged page')
    missing, inlined, shipped = [], [], []
    for name, who in sorted(wanted.items()):
        if name in ('app.js',):
            pass
        src = os.path.join(a.src, name)
        if os.path.exists(src):
            body = open(src, 'r', encoding='utf-8', errors='replace').read()
            # A file the bundler rewrote (app.js gets the room base and the service worker touched) is still
            # inlined, so the probe is a slice from the middle rather than the whole file.
            mid = body[len(body) // 2:len(body) // 2 + 160]
            if mid and mid in page:
                inlined.append(name)
                continue
        if os.path.exists(os.path.join(a.assets, name)):
            shipped.append(name)
            continue
        missing.append((name, sorted(who)))

    for name in inlined:
        print('  inlined: %s' % name)
    for name in shipped:
        print('  in the package as its own file: %s' % name)
    if missing:
        print('FAIL: the page can ask for these scripts at runtime and the package carries neither an inlined '
              'copy nor the file itself:')
        for name, who in missing:
            print('  %s (named in %s)' % (name, ', '.join(who)))
        print('  A packaged page that asks for a script it does not carry gets whatever the local server answers '
              'for a missing path, and that is how a door froze on 1.5.36.')
        return 1
    print('every script the page can ask for is in the package: %d inlined, %d shipped as files'
          % (len(inlined), len(shipped)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
