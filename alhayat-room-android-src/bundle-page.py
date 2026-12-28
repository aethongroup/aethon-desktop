#!/usr/bin/env python3
"""Turn the Al-Hayat Room web app into the single HTML file the Android package carries.

    python3 bundle-page.py --src ../alhayat-room/app --out app/src/main/assets/app.html \
        --room-base https://alhayat-room.aethongroup.workers.dev/room/hayat --version 1.5.16

Why one file: the package serves the page from a socket on 127.0.0.1 (see MainActivity), and a page
that still has to fetch a stylesheet, a font or an icon from the internet is not an app that opens
without one. Everything the page needs is inlined here: the six scripts, both stylesheets, the
fonts as data URIs, the subject icons and the centre mark.

Two things are injected and must not be lost:
  * window.AH_ROOM_BASE - the room server, as an absolute https address. Inside the package the
    page's own origin is http://127.0.0.1:<port>, so a page that derives the server from its origin
    would talk to itself and every room call would fail.
  * an alhayat-web-<x.y.z> stamp in the head, which is what the build reads its version from.
"""
import argparse, base64, json, os, re, subprocess, sys

def _room_base():
    """tools/release/room_base.py, from wherever this build was checked out."""
    here = os.path.dirname(os.path.abspath(__file__))
    for cand in (here, os.path.dirname(here), '/workspace', os.getcwd()):
        root = os.path.abspath(cand)
        for up in (root, os.path.dirname(root), os.path.dirname(os.path.dirname(root))):
            p = os.path.join(up, 'tools', 'release')
            if os.path.exists(os.path.join(p, 'room_base.py')):
                sys.path.insert(0, p)
                import room_base
                return room_base
    sys.exit('refusing: tools/release/room_base.py was not found, so no script was told where the room is')


def declares_build_tag(html):
    """Does this page CARRY a <meta name="build">, or only ask about one?

    THE QUESTION IS THE WHOLE POINT. This test used to be the bare substring 'name="build"', and app.js:953 reads the
    page's own stamp with document.querySelector('meta[name="build"]') - so the guard refused a page that only asks what
    shell it is, with a message about a hand-written stamp that was not there. Every six-behaviours run died at its first
    step on that sentence (run 52082057097: "the shell this tree builds: alhayat-room-web-1.5.281 / refusing:
    alhayat-room/app/index.html carries a hand-written <meta name="build">"). A guard that fires on the question is not
    guarding the answer, and its failing side had been firing on correct input for as long as that line has existed.

    Four cases, and the last three are the ones a regex written to dodge one false positive gets wrong: the selector alone
    is accepted; a real tag is refused; a page carrying BOTH is refused; and the tag spelled with single quotes or with
    extra whitespace between meta and name is refused.
    """
    return re.search(r'<meta\s+name=["\']build["\']', html, re.I) is not None


SELF_TEST_CASES = [
    ('a page that only reads its own stamp is accepted',
     '<script>document.querySelector(\'meta[name="build"]\')</script>', False),
    ('a page that carries a stamp is refused',
     '<meta name="build" content="alhayat-room-web-1.5.24">', True),
    ('a page carrying both is refused',
     '<meta name="build" content="x"><script>document.querySelector(\'meta[name="build"]\')</script>', True),
    ('the tag in single quotes is refused',
     "<meta name='build' content='x'>", True),
    ('the tag with extra whitespace is refused',
     '<meta   name="build"   content="x">', True),
]


def self_test():
    bad = 0
    for name, html, want in SELF_TEST_CASES:
        got = declares_build_tag(html)
        ok = got == want
        print(('PASS: ' if ok else 'FAIL: ') + name + (' -> ' + ('refused' if got else 'accepted')))
        if not ok:
            bad += 1
    print('bundle-page build-stamp self-test: %d of %d cases behaved' % (len(SELF_TEST_CASES) - bad, len(SELF_TEST_CASES)))
    return 0 if bad == 0 else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--room-base', required=True)
    ap.add_argument('--version', required=True)
    a = ap.parse_args()
    S = a.src
    read = lambda p: open(os.path.join(S, p), 'rb').read()
    html = read('index.html').decode('utf-8')

    def datauri(path, mime):
        return 'data:%s;base64,%s' % (mime, base64.b64encode(read(path)).decode())

    # ---------- the fonts ----------
    # Each sheet declares the same woff2 file once per weight: Cairo's three files are declared for 400, 600,
    # 700, 800 and 900, and JetBrains Mono's six for 400, 500 and 700, because these are static files and the
    # CSS was written out per weight. On the site that costs nothing - five @font-face rules naming one URL are
    # one download. In a single-file page it costs everything, because the file is inlined once per rule.
    # Measured on the shipped 1.5.25 page on 2026-12-17: 53 data URIs carrying 29 distinct payloads, 1,291,040
    # characters of base64 for 681,272 characters of font - 610,768 characters of the same bytes written twice
    # or five times.
    # So the blocks are grouped by everything except their weight, and a group whose weights form a run is
    # emitted once with that run as its range. The glyphs are the same file for the same weights either way: a
    # face claiming 400-900 uses the bytes a face claiming each of those weights one at a time did, and no
    # synthesis is involved in either shape. The page then carries each file exactly once.
    fonts_css = ''
    for sheet in ('cairo.css', 'mono.css', 'plex.css'):
        html = html.replace('<link rel="stylesheet" href="fonts/%s">' % sheet, '')
    groups, order = {}, []
    for sheet in ('cairo.css', 'mono.css', 'plex.css'):
        text = read('fonts/' + sheet).decode('utf-8')
        for block in re.findall(r'@font-face\s*\{(.*?)\}', text, re.S):
            def field(name, default=None, b=block):
                m = re.search(name + r':\s*([^;]+);', b)
                return m.group(1).strip() if m else default
            family, weight, src = field('font-family'), field('font-weight'), field('src')
            if not (family and weight and src):
                sys.exit('refusing: a @font-face in fonts/%s has no family, weight or src' % sheet)
            m = re.search(r'url\(([^)]+\.woff2)\)', src)
            if not m:
                sys.exit('refusing: a @font-face in fonts/%s does not name a woff2 file' % sheet)
            key = (family, field('font-style', 'normal'), m.group(1), field('unicode-range'),
                   field('font-display', 'swap'))
            if key not in groups:
                groups[key] = []
                order.append(key)
            groups[key].append(int(weight))
    for key in order:
        family, style, file, urange, display = key
        weights = sorted(set(groups[key]))
        weight = str(weights[0]) if len(weights) == 1 else '%d %d' % (weights[0], weights[-1])
        parts = ['font-family:%s' % family, 'font-style:%s' % style, 'font-weight:%s' % weight,
                 'font-display:%s' % display,
                 'src:url(%s) format("woff2")' % datauri('fonts/' + file, 'font/woff2')]
        if urange:
            parts.append('unicode-range:%s' % urange)
        fonts_css += '@font-face{%s}\n' % ';'.join(parts)
    print('fonts: %d @font-face block(s) for %d file(s)' % (len(order), len(set(k[2] for k in order))))
    css = re.sub(r'url\(([^)]+\.woff2)\)',
                 lambda m: 'url(%s)' % datauri('fonts/' + m.group(1), 'font/woff2'),
                 read('styles.css').decode('utf-8'))
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">', '')
    html = html.replace('brand/alhayat-centre.png', datauri('brand/alhayat-centre.png', 'image/png'))

    # WHICH SCRIPTS THE PAGE LOADS IS THE DOCUMENT'S ANSWER, NOT A LIST IN THIS FILE. This walked a tuple of
    # seven names until 2026-12-22. index.html names eight - the eighth is <script src="chat.js?v=2"> - so
    # chat.js was neither inlined nor in assets, and the packaged page asked the local server for a script the
    # APK did not carry, got the page back, and the chat section never ran on the phone. Same shape as
    # 1.5.36's content.js, one year later, in the same file: a list of names is a second source for what the
    # page references, and the second source is the one that goes stale.
    # The tags are read now, the ?v= is not part of the filename, and a script the document names and the
    # source does not carry is refused instead of skipped.
    room_base_mod = _room_base()
    for ref in re.findall(r'<script[^>]+src="([^"]+)"[^>]*>\s*</script>', html):
        name = ref.split('?')[0]
        # A SCRIPT IN A SUBDIRECTORY IS STILL IN THE PACKAGE. This refused any reference containing a slash, which
        # was the right test while every script sat flat beside index.html. The tools library added
        # vendor/xlsx-0.20.3.mini.min.js at 1.5.286, and every Android cut from 1.5.286 to 1.5.290 stopped here and
        # published nothing, so the phone stayed on 1.5.284 while the site moved four releases - a page the package
        # cannot compose is a cut that does not happen, and nothing said so anywhere the phone could see it. The test
        # is containment now: the path has to resolve inside the source tree, and the file has to be there.
        full = os.path.normpath(os.path.join(S, name))
        if name.startswith('http') or not full.startswith(os.path.normpath(S) + os.sep):
            sys.exit('refusing: the page loads a script from outside the package: %s' % ref)
        if not os.path.exists(full):
            sys.exit('refusing: the page loads %s and %s does not carry it, so the package would ask its own '
                     'server for a script it does not have' % (ref, S))
        src = read(name).decode('utf-8')
        # EVERY script that declares the room, through the one shared rule - app.js and chat.js each carry
        # their own copy of that line in their own shape, and 1.5.74 shipped with only one of them rewritten.
        src, _ = room_base_mod.rewrite(src, a.room_base, name)
        src = re.sub(r'navigator\.serviceWorker\.register\([^)]*\)', 'Promise.resolve()', src)
        # the centre mark is drawn from a template string in app.js as well as from index.html
        src = src.replace('brand/alhayat-centre.png',
                          datauri('brand/alhayat-centre.png', 'image/png'))
        src = src.replace('</script>', '<\\/script>')
        html = html.replace('<script src="%s"></script>' % ref, '<script>\n%s\n</script>' % src)

    # every brand image the page names, not just the centre mark. The mark arrived after this script was
    # written and the script refused the whole composition for it - which is why the packaged page stayed at
    # the build that predates it while three releases edited only the comment on top. A list of one filename
    # is what let that happen, so this walks what the page actually references.
    for brand in sorted(set(re.findall(r'["\'](brand/[^"\']+\.png)["\']', html))):
        if os.path.exists(os.path.join(S, brand)):
            html = html.replace('"%s"' % brand, '"%s"' % datauri(brand, 'image/png'))
    # the subject icons are built at runtime from a path, so the files themselves are inlined. This walked a
    # hand-written tuple of five names until 2026-12-17, and the day a sixth and seventh subject were added the
    # page was refused for the two files the list did not name - which is the list doing its job loudly, and
    # still the wrong shape: a list of names is a second source for what the page references. It reads the
    # directory now, so an icon that exists is an icon that travels, and the refusal below stays as the backstop
    # for anything else the page points at.
    icon_dir = os.path.join(S, 'icons')
    for fn in (sorted(os.listdir(icon_dir)) if os.path.isdir(icon_dir) else []):
        if not fn.endswith('.svg'):
            continue
        p = 'icons/%s' % fn
        html = html.replace('"%s"' % p, '"%s"' % datauri(p, 'image/svg+xml'))

    html = html.replace('<link rel="stylesheet" href="styles.css">',
                        '<style>\n%s\n%s\n</style>' % (fonts_css, css))
    # THE SECOND STYLESHEET. The page links desktop.css for the window's layout from 1080 up, and it was added to
    # index.html without teaching this bundler about it - so the Android cut began refusing with "the page still
    # points at files it would have to fetch: ['desktop.css']" (run 52148713153, 2026-12-27), and no APK could be
    # cut at all. Same treatment as styles.css, in the same order the page linked them, so the cascade is unchanged.
    if os.path.isfile(os.path.join(S, 'desktop.css')):
        desktop_css = open(os.path.join(S, 'desktop.css'), encoding='utf-8').read()
        html = html.replace('<link rel="stylesheet" href="desktop.css">',
                            '<style>\n%s\n</style>' % desktop_css)
    html = html.replace('<script>',
                        '<script>window.AH_ROOM_BASE="%s";</script>\n<script>' % a.room_base, 1)
    html = html.replace('<head>', '<head>\n<!-- alhayat-web-%s -->' % a.version, 1)

    # The room shell this package carries, stamped from the shell's own version.json - the same source the
    # site's build stamps its served page from. The page used to carry a <meta name="build"> typed by hand into
    # a snapshot of the shell, and that line said alhayat-room-web-1.5.16 inside every package built for three
    # releases while the host served 1.5.21: the app on his phone opened a room five shells old. A stamp typed
    # into a snapshot is a second version source, and it drifted the way a second version source always does.
    # That snapshot lived at alhayat-room-android-src/page/ and was deleted on 2026-12-22, once nothing read it:
    # this script bundles alhayat-room/app, which is the one copy of the page, so a second copy could only ever
    # be a second place to fix the same thing and a second way for the two to disagree.
    shell_doc = json.loads(read('version.json').decode('utf-8'))
    shell_v = shell_doc.get('webVersion') or shell_doc.get('version')
    if not re.match(r'^\d+\.\d+\.\d+$', shell_v or ''):
        sys.exit('refusing: %s/version.json names %r, which is not a x.y.z shell version' % (S, shell_v))
    # A STAMP THE PAGE CARRIES, NOT A STAMP THE PAGE ASKS ABOUT. This test used to be the substring 'name="build"',
    # and app.js:953 reads the page's own stamp with document.querySelector('meta[name="build"]') - so the guard refused
    # a page that only asks what shell it is, with a message about a hand-written stamp that was not there. Every
    # six-behaviours run died at its first step on that sentence (run 52082057097, "the shell this tree builds:
    # alhayat-room-web-1.5.281 / refusing: alhayat-room/app/index.html carries a hand-written <meta name="build">").
    # A guard that fires on the question is not guarding the answer: this matches the TAG.
    # ABSENT AND STALE ARE DIFFERENT FACTS, AND ONLY ONE OF THEM CAN LIE. This file used to be the guard's input
    # only after the page was composed, and the composed page is written to the tree path - so for a while the
    # thing being refused was a CHECKED-IN copy of that asset (alhayat-room-web-1.5.24, while the tree built
    # 1.5.282): the guard was reporting a state the build had already left. The twin is deleted and ignored now,
    # so this refusal can only fire on a page someone handed the script. A lane that skips the compose step gets
    # a missing file, which is loud, rather than an old number, which reads like a product defect.
    if declares_build_tag(html):
        sys.exit('refusing: %s/index.html carries a hand-written <meta name="build">; the room shell stamp '
                 'comes from version.json only, or the package declares a shell nobody deployed' % S)
    # THE PAGE CARRIES THE CONTENT ID THE SITE CARRIES, NOT A DISPLAY STAMP. Measured 2026-12-28 on the published
    # 1.5.322 APK: its assets/app.html said <meta name="build" content="alhayat-room-web-1.5.322"> while the site
    # served vf67414e88520, so room-parity-check.mjs - whose whole job is to hold the installed app to the served
    # page - could only report DRIFT, because a release number and a content id are two different kinds of name
    # for the same build. The site moved to the content id at 1.5.321 (build.sh writes it from build-id.py); this
    # script was the second writer of the same page and kept the old stamp. One derivation, two packagers.
    cid = ''
    try:
        repo = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        cid = subprocess.run([sys.executable, os.path.join(repo, 'tools/release/build-id.py'), 'alhayat-room',
                              '--from-tree', S], capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
    except Exception as e:
        sys.exit('refusing: the content id could not be derived from %s (%s), and a package stamped with a release '
                 'number instead is a package the parity check cannot compare with the site' % (S, e))
    if not re.match(r'^v[0-9a-f]{7,}$', cid or ''):
        sys.exit('refusing: build-id.py named %r, which is not a v-plus-hex content id' % cid)
    html = html.replace('</head>', '<meta name="build" content="%s">\n</head>' % cid, 1)
    print('room shell: alhayat-web-%s, content id %s, from %s/version.json' % (shell_v, cid, S))
    left = sorted(set(re.findall(r'["\']((?:icons|brand|fonts)/[^"\']+)["\']', html)))
    # and any script or stylesheet the page still asks for by name: a packaged page that fetches its own code
    # from a server that answers every unknown path with this same page is the failure above, and it was only
    # ever checked for images and fonts.
    left += sorted(set(re.findall(r'<(?:script|link)[^>]+(?:src|href)="((?!https?:|data:|#)[^"]+\.(?:js|css))"',
                                  html)))
    if left:
        sys.exit('refusing: the page still points at files it would have to fetch: %s' % left)
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    open(a.out, 'w', encoding='utf-8').write(html)
    # THE COURSE TRAVELS AS ITS OWN FILE, BECAUSE THE PAGE ASKS FOR IT AT RUNTIME. 1.5.36 took the
    # <script src="content.js"> out of index.html so the door could paint before the course, and this bundler
    # inlines only the scripts the document names - so the course stopped travelling at all. The packaged page
    # then asked the local server for /content.js, got the page back, and died on "Unexpected token '<'" with
    # the student still standing on the door. Inlined when the document names it, shipped beside the page when
    # it does not: either way it is in the package, and the build's asset check reads this file.
    if '<script src="content.js"></script>' in html:
        sys.exit('refusing: index.html names content.js, so it should have been inlined above')
    out_course = os.path.join(os.path.dirname(a.out), 'content.js')
    course = read('content.js')
    open(out_course, 'wb').write(course)
    print('course: %d bytes -> %s, loaded by the page at runtime' % (len(course), out_course))
    print('%s  %d bytes  alhayat-web-%s' % (a.out, os.path.getsize(a.out), a.version))

if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    main()
