#!/usr/bin/env python3
"""Regenerate the mark that CORTEX's opening screens carry inside themselves.

The mark is a data URI because a fetched image has to arrive and decode before the first overlay
frame can contain it, and on a slow device that means an overlay that is up with nothing on it.
A hand-edited base64 blob drifts: someone changes the source image and the embed keeps the old one,
which is the same class of fault as a version number that never changes.

So this script is the only thing that writes those constants. Run it after changing a mark file.
  python3 tools/make-open-mark.py          rewrite the constants
  python3 tools/make-open-mark.py --check   verify they match the sources, exit 1 if not
"""
import base64, hashlib, io, pathlib, re, sys

# Exit 2 is "this environment cannot run the check", which is not the same claim as exit 1, "the marks have
# drifted". Measured 2026-12-14: the deploy runner has no Pillow, so the check raised ModuleNotFoundError inside
# main() and the deploy printed a bare python traceback. Nobody could tell a missing package from a wrong mark.
COULD_NOT_RUN = 2

ROOT = pathlib.Path(__file__).resolve().parents[1]
# The size is the size the screen DRAWS, not a thumbnail: the overlay scales the mark to 0.296 of the
# short side and grows it to 1.52x (about 324px on a 1280x720 desktop), and the shared splash draws
# 0.46 of the short side (368px there). A 96px embed upscaled to those sizes is visibly blocky, which
# is the soft-then-sharp fault with nothing to sharpen into. Each entry: source, file, constant,
# pattern, longest side, webp quality.
TARGETS = [
    ('public/cortex-mark.png', 'public/cortex-open.js', 'THUMB', r"(var THUMB = ')([^']*)(')", 384, 85),
    ('public/icon-512.png', 'public/aethon-splash.js', 'DEFAULT_MARK', r"(var DEFAULT_MARK=')([^']*)(')", 512, 90),
]
HASH_FILE = ROOT / 'tools' / 'open-mark.hash'


def embed(source: pathlib.Path, size: int, quality: int) -> str:
    from PIL import Image
    im = Image.open(source).convert('RGBA')
    im.thumbnail((size, size), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=quality, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


def main() -> int:
    check = '--check' in sys.argv
    try:
        from PIL import Image  # noqa: F401 - presence is the question, embed() imports it for use
    except ImportError:
        print('make-open-mark: COULD-NOT-RUN - this needs Pillow (PIL) and the environment has none. '
              'That is the environment, not drift in the marks: install it (python3 -m pip install pillow) '
              'rather than reading this as a failed check.')
        return COULD_NOT_RUN
    lines, drift = [], []
    for src, target, name, pattern, size, quality in TARGETS:
        source = ROOT / src
        if not source.exists():
            print(f'missing mark source: {src}')
            return 1
        uri = embed(source, size, quality)
        lines.append(f'{hashlib.sha256(source.read_bytes()).hexdigest()}  {src}')
        path = ROOT / target
        text = path.read_text()
        m = re.search(pattern, text)
        if not m:
            print(f'{target}: {name} is not in the shape this script writes')
            return 1
        if m.group(2) == uri:
            continue
        if check:
            drift.append(f'{target}: {name} does not match {src}')
            continue
        path.write_text(text[:m.start(2)] + uri + text[m.end(2):])
        print(f'{target}: {name} regenerated from {src}')
    if check:
        if drift:
            for d in drift:
                print(d)
            return 1
    hash_text = '\n'.join(lines) + '\n'
    if check:
        if not HASH_FILE.exists() or HASH_FILE.read_text() != hash_text:
            print('tools/open-mark.hash does not match the mark sources')
            return 1
    else:
        HASH_FILE.write_text(hash_text)
    print('open mark: ok' if check else 'open mark: written')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
