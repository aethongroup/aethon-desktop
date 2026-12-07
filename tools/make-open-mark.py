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

# app: (overlay file, source mark, constant name, rendered size)
APPS = {
    'eon': ('eon-android-src/www/eon-open.js', 'eon-android-src/www/eon-mark.png', 'THUMB', 96),
    'lucid': ('lucid-web/lucid-open.js', 'lucid-web/icon-512.png', 'THUMB', 96),
    'cortex': ('cortex/desk-src/app/aethon-splash.js', 'cortex/desk-src/app/icon-512.png', 'INLINE_MARK', 96),
}
HASHFILE = os.path.join(ROOT, 'tools', 'open-mark.hash')


def webp_data_uri(path, size):
    tmp = '/tmp/open-mark-%d.webp' % size
    subprocess.run(['magick', os.path.join(ROOT, path), '-resize', '%dx%d' % (size, size),
                    '-quality', '80', tmp], check=True)
    with open(tmp, 'rb') as fh:
        return 'data:image/webp;base64,' + base64.b64encode(fh.read()).decode('ascii')


def main():
    check = '--check' in sys.argv
    # --hash-only records what the current embeds were generated from without
    # rewriting them: the shipped marks are the ones that passed a gate, and a
    # regenerated blob is a new mark until a gate has seen it.
    hash_only = '--hash-only' in sys.argv
    hashes = {}
    stale = []
    for app, (overlay, src, const, size) in APPS.items():
        src_path = os.path.join(ROOT, src)
        with open(src_path, 'rb') as fh:
            hashes[app] = hashlib.sha256(fh.read()).hexdigest()
        uri = webp_data_uri(src, size)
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

    if check and not hash_only:
        if stale:
            return 1
        return 0

    with open(HASHFILE, 'w') as fh:
        for app in sorted(hashes):
            fh.write('%s %s\n' % (hashes[app], APPS[app][1]))
    print('wrote %s' % os.path.relpath(HASHFILE, ROOT))
    return 0


if __name__ == '__main__':
    sys.exit(main())
