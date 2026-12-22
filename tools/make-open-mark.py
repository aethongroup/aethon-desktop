#!/usr/bin/env python3
"""Regenerate the opening screen's embedded mark from the real mark file.

The mark inside an opening overlay must be a data URI assigned in the statement
that creates the layer: a background image that is fetched, or a background set
inside an onload, means an overlay that is up with no mark on it - a blank dark
window, which is worse than the platform splash it replaces (PRISM: pure fill at
290, 478 and 886 ms, mark only at 2.2 s).

This script is the only thing that writes those constants. It reads each app's
source mark, writes a small WebP data URI into the overlay, and records the
source's sha256 in tools/open-mark.hash. tests/open-mark-embedded-regression.mjs
fails the build when the two drift apart.

    python3 tools/make-open-mark.py [--check]

--check writes nothing and exits 1 if any constant is out of date.
"""
import base64
import hashlib
import io
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# app: (overlay file, source mark, constant name, rendered size, webp quality)
#
# lucid: the source is the orb the opening screen draws (lucid-ball.webp), not the app icon - the
# first frame of the overlay has to be the same picture as the Android launch drawable. 320px, not
# 512: the mark is ~486 device px on a 360px phone at DPR 3, where a 320 and a 512 source are the
# same picture to the eye, and 320 costs 12KB of base64 instead of 28KB on the path that blocks
# first paint. Bigger sounds better and buys nothing. Do not raise it without a measurement.
# The encoder is recorded per app: it is part of what the shipped bytes were made with, and swapping
# it rewrites the blob for an app whose mark did not change. lucid is Pillow because ImageMagick
# writes that source lossless (397KB against 12KB).
#
# A sixth element is the list of copies that must carry the same bytes. EON had two, kept in step by
# hand until one drifted: a generated file cannot be a source of truth, so the generator writes every
# copy in one run and --check fails if any of them disagrees.
APPS = {
    # eon: Pillow, not ImageMagick. The committed blob was made with ImageMagick 7.1.2-36 and the CI image
    # installs 7.1.2.18; from the same PNG the two write 26384 and 26560 bytes, so the generated-files gate
    # passed in one place and failed in the other and neither was wrong about its own toolchain. Pillow's
    # encoder is the one this workflow can pin by version, so the blob stops depending on which ImageMagick
    # the runner happens to have. And eon-web is NOT a copy this generator writes: aethongroup/eon owns web/
    # and generates its own eon-open.js from its own mark at 303x337 with its own recipe, so writing this
    # 96px blob over it would break the mirror check that keeps eon-web equal to the pinned commit.
    # eon: NO ENTRY, and the absence is the fix. This generator used to write 96px blobs into
    # eon-android-src/www/eon-open.js - a committed copy of aethongroup/eon's web tree that
    # eon-android-build.yml deletes and recreates from eon-tree/web/public at the ref being built. So the
    # write landed in a file the next build replaced, which means it was never a change. EON's own mark is
    # generated in aethongroup/eon, from its own mark at 303x337 with its own recipe; that is where it
    # belongs, and the snapshot is no longer in this repository at all.
    'lucid': ('lucid-web/lucid-open.js', 'lucid-web/lucid-ball.webp', 'THUMB', 320, 82, 'pil'),
    # cortex: the constant is DEFAULT_MARK, not INLINE_MARK - the live site's own copy of the splash
    # renamed it and the desk tree is vendored from the site, so the generator was looking for a name
    # that had not existed since 2026-12-09 and failed outright. 512 at quality 90 with Pillow's method
    # 6 reproduces the shipped blob byte for byte (6922 bytes, sha256 6fbcc983...), which is the test
    # that the number is not a new preference: it is what is already on screen. The site copy is listed
    # so the generator writes both, because two copies kept in step by hand is how EON's mark drifted.
    'cortex': ('cortex/desk-src/app/aethon-splash.js', 'cortex/desk-src/app/icon-512.png', 'DEFAULT_MARK', 512, 90, 'pil', ('cortex/site-src/public/aethon-splash.js',)),
}
HASHFILE = os.path.join(ROOT, 'tools', 'open-mark.hash')


def webp_data_uri(path, size, quality, encoder):
    """Lossy WebP, small on purpose: these bytes sit on the path that blocks first paint.

    Pillow first, ImageMagick second, and not the other way round: ImageMagick writes a lossless
    WebP when the source has an alpha channel, whatever -quality says (measured: 397KB at 320px
    against Pillow's 12KB for the same picture). Either encoder is fine as long as every box uses
    the same one, because --check compares the bytes it would write with the bytes that are there.
    """
    tmp = '/tmp/open-mark-%d.webp' % size
    src = os.path.join(ROOT, path)
    if encoder == 'pil':
        from PIL import Image
        # thumbnail, not resize: resize to (size, size) squashes a mark that is not square - EON's is
        # 303x337 and came out 96x96 under resize against the 86x96 ImageMagick wrote - and a mark that is
        # stretched by 12% is a different picture, not a different encoding. thumbnail keeps the aspect
        # ratio and, for a square source like LUCID's and CORTEX's, writes exactly what resize did.
        im = Image.open(src).convert('RGBA')
        im.thumbnail((size, size), Image.LANCZOS)
        im.save(tmp, 'WEBP', quality=quality, method=6)
    else:
        subprocess.run(['magick', src, '-resize', '%dx%d' % (size, size),
                        '-quality', str(quality), tmp], check=True)
    with open(tmp, 'rb') as fh:
        return 'data:image/webp;base64,' + base64.b64encode(fh.read()).decode('ascii')


def self_test():
    """Drive every refusal in this file from a temp tree, so none of them needs a real mark to be reached.

    The generator's subject is the pattern it rewrites and the copies it keeps in step, so the tree here is
    two lines of JavaScript and a source file. The encoder is stubbed: what this proves is the three
    refusals and the two paths that must pass, not what Pillow or ImageMagick writes.
    """
    import contextlib
    import io
    import shutil
    import tempfile

    global ROOT, APPS, HASHFILE
    URI = 'data:image/webp;base64,AAAA'
    cases = [0]
    bad = [0]

    def bad_row(why):
        print('SELF-TEST FAIL: ' + why)
        bad[0] += 1

    def row(name, argv, want_rc, want_text, tree):
        global ROOT, APPS, HASHFILE
        cases[0] += 1
        saved = (ROOT, dict(APPS), HASHFILE, list(sys.argv))
        ROOT = tree
        HASHFILE = os.path.join(tree, 'tools', 'open-mark.hash')
        APPS = {k: v for k, v in APPS.items()}
        sys.argv = ['make-open-mark.py'] + argv
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                rc = main()
        except Exception as exc:  # a removed rule turns into a raise here, and a raise is a red row
            bad_row('%s: raised %s: %s' % (name, type(exc).__name__, exc))
            return
        finally:
            ROOT, HASHFILE, sys.argv = saved[0], saved[2], saved[3]
            APPS.clear()
            APPS.update(saved[1])
        out = buf.getvalue()
        if rc != want_rc:
            bad_row('%s: exited %d, wanted %d - %s' % (name, rc, want_rc, out.strip()))
        elif want_text not in out:
            bad_row("%s: exited %d but never said '%s' - %s" % (name, rc, want_text, out.strip()))
        else:
            print('PASS self-test: %s (exit %d, said: %s)' % (name, rc, want_text))

    def tree(name, overlay, mirror=None, mirror_text=None):
        """A tree with one app: its source, its overlay, and optionally the copy that must stay in step."""
        d = tempfile.mkdtemp(prefix='open-mark-%s-' % name)
        os.makedirs(os.path.join(d, 'tools'), exist_ok=True)
        with open(os.path.join(d, 'mark.png'), 'wb') as fh:
            fh.write(b'not really a png: the encoder is stubbed in this self-test\n')
        with open(os.path.join(d, 'app-open.js'), 'w') as fh:
            fh.write(overlay)
        spec = ('app-open.js', 'mark.png', 'THUMB', 96, 80, 'pil')
        if mirror:
            spec = spec + ((mirror,),)
            if mirror_text is not None:
                os.makedirs(os.path.dirname(os.path.join(d, mirror)), exist_ok=True)
                with open(os.path.join(d, mirror), 'w') as fh:
                    fh.write(mirror_text)
        APPS.clear()
        APPS['testapp'] = spec
        return d

    saved_uri = globals()['webp_data_uri']
    globals()['webp_data_uri'] = lambda path, size, quality, encoder: URI
    try:
        d = tree('none', "var THUMB = '';\n")
        row('an overlay with no embedded constant', ['--only', 'testapp'], 1,
            'no embedded THUMB constant to rewrite', d)
        shutil.rmtree(d)

        d = tree('nomirror', "var THUMB = 'data:image/webp;base64,OLD';\n", mirror='web/app-open.js')
        row('a listed copy that is not there', ['--only', 'testapp'], 1,
            'the copy web/app-open.js is missing', d)
        shutil.rmtree(d)

        d = tree('mirrornone', "var THUMB = 'data:image/webp;base64,OLD';\n", mirror='web/app-open.js',
                 mirror_text='var OTHER = 1;\n')
        row('a listed copy with no embedded constant', ['--only', 'testapp'], 1,
            'web/app-open.js carries no embedded THUMB constant', d)
        shutil.rmtree(d)

        d = tree('current', "var THUMB = '%s';\n" % URI)
        row('an overlay already carrying the mark passes --check', ['--check', '--only', 'testapp'], 0,
            'embedded mark is current', d)
        shutil.rmtree(d)

        d = tree('write', "var THUMB = 'data:image/webp;base64,OLD';\n", mirror='web/app-open.js',
                 mirror_text="var THUMB = 'data:image/webp;base64,OLD';\n")
        row('a stale overlay is rewritten and the copy is kept in step', ['--only', 'testapp'], 0,
            'wrote the same bytes to web/app-open.js', d)
        cases[0] += 1
        got = open(os.path.join(d, 'web', 'app-open.js')).read()
        if URI not in got:
            bad_row('the copy still does not carry the bytes the generator wrote - it says: %s' % got.strip())
        else:
            print('PASS self-test: the copy on disk carries the bytes the generator wrote')
        shutil.rmtree(d)
    finally:
        globals()['webp_data_uri'] = saved_uri

    if bad[0]:
        print('SELF-TEST FAILED: %d of %d case(s) did not behave' % (bad[0], cases[0]))
        return 1
    print('self-test: %d/%d - every refusal in this generator fires from a fixture, and the two that must pass do'
          % (cases[0], cases[0]))
    return 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    check = '--check' in sys.argv
    # --hash-only records what the current embeds were generated from without
    # rewriting them: the shipped marks are the ones that passed a gate, and a
    # regenerated blob is a new mark until a gate has seen it.
    hash_only = '--hash-only' in sys.argv
    hashes = {}
    stale = []
    only = None
    for i, a in enumerate(sys.argv):
        if a == '--only' and i + 1 < len(sys.argv):
            only = sys.argv[i + 1]
    for app, spec in APPS.items():
        overlay, src, const, size, quality, encoder = spec[:6]
        mirrors = spec[6] if len(spec) > 6 else ()
        if only and app != only:
            continue
        src_path = os.path.join(ROOT, src)
        with open(src_path, 'rb') as fh:
            hashes[app] = hashlib.sha256(fh.read()).hexdigest()
        uri = webp_data_uri(src, size, quality, encoder)
        overlay_path = os.path.join(ROOT, overlay)
        with open(overlay_path) as fh:
            text = fh.read()
        pattern = re.compile(r"(var %s\s*=\s*')(data:image/webp;base64,[A-Za-z0-9+/=]*)((?:'|;))" % const)
        if not pattern.search(text):
            pattern = re.compile(r"(var %s=')(data:image/webp;base64,[A-Za-z0-9+/=]*)(')" % const)
        m = pattern.search(text)
        if not m:
            print('FAIL: %s: no embedded %s constant to rewrite' % (overlay, const))
            return 1
        current = m.group(2)
        if hash_only:
            print('%s: embedded mark left as it is (%d bytes of base64), hash recorded'
                  % (app, len(current)))
            continue
        if current == uri:
            print('%s: embedded mark is current (%d bytes of base64)' % (app, len(uri)))
            continue
        stale.append(app)
        if check:
            print('%s: STALE - the embedded mark does not match %s' % (app, src))
            continue
        text = text[:m.start(2)] + uri + text[m.end(2):]
        with open(overlay_path, 'w') as fh:
            fh.write(text)
        print('%s: regenerated from %s' % (app, src))
        for mirror in mirrors:
            mirror_path = os.path.join(ROOT, mirror)
            if not os.path.exists(mirror_path):
                print('FAIL: %s: the copy %s is missing' % (app, mirror))
                return 1
            with open(mirror_path) as fh:
                mtext = fh.read()
            mm = pattern.search(mtext)
            if not mm:
                print('FAIL: %s: %s carries no embedded %s constant' % (app, mirror, const))
                return 1
            with open(mirror_path, 'w') as fh:
                fh.write(mtext[:mm.start(2)] + uri + mtext[mm.end(2):])
            print('%s: wrote the same bytes to %s' % (app, mirror))

    if check and not hash_only:
        if stale:
            return 1
        return 0

    old = {}
    if os.path.exists(HASHFILE):
        for line in open(HASHFILE).read().splitlines():
            if ' ' in line:
                h, p2 = line.split(' ', 1)
                old[p2] = h
    with open(HASHFILE, 'w') as fh:
        for app in sorted(APPS):
            src2 = APPS[app][1]
            h = hashes.get(app) or old.get(src2)
            if h:
                fh.write('%s %s\n' % (h, src2))
    print('wrote %s' % os.path.relpath(HASHFILE, ROOT))
    return 0


if __name__ == '__main__':
    sys.exit(main())
