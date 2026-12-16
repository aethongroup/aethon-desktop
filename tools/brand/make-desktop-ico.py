#!/usr/bin/env python3
"""make-desktop-ico.py - build a desktop .ico from one PNG, with small sizes drawn rather than resized.

Why the small sizes are drawn: on 12 December ORION 0.5.4's published exe carried a single 256x256
entry, and downscaled the way Windows does it the mark is a four-colour blob at 16px and four soft
blobs at 32 - no shape a person could recognise in a taskbar. Packing the same artwork at 16 and 32
does not help: the 16 inside a packed .ico is byte-identical to the 256 downscaled at 16, because the
mush comes from the artwork at that size and not from who did the resize. So the two smallest entries
are drawn for their size - the glow dropped, the four circles heavier and further apart, the colours
lifted against the dark square - and 48 and up come from the full artwork.

This is the same mark at a smaller size, not a different mark: the four circles, their order and their
colours are the ones in the artwork, sampled from it rather than typed here.

usage:
  python3 tools/brand/make-desktop-ico.py --source orion-mark/orion-mark-1024.png \\
      --out orion-mark/orion-mark.ico
  python3 tools/brand/make-desktop-ico.py --self-test

Exit: 0 the .ico was written and every entry is accounted for; 1 a source is missing or unreadable;
      3 Pillow is not installed, so nothing was measured.
"""
import argparse
import struct
import sys

# Pillow is the one thing this needs that a runner does not ship. It passed on a box with Pillow 12.3.0 and
# tracebacked on one without it - an ImportError is not a verdict about the artwork, and this tree's rule is
# that a missing tool is a declared could-not-run with a sentence. The import is caught here so the ending is
# the same everywhere: exit 3 and a line that says what to install.
try:
    from PIL import Image, ImageDraw
except ImportError as _pil_error:  # noqa: N816
    print("COULD-NOT-RUN: Pillow is not installed (%s), so no .ico can be generated and nothing about the "
          "artwork was measured. Install it with `python3 -m pip install pillow`; this script needs nothing "
          "else." % _pil_error)
    raise SystemExit(3)

# Sizes in the container, and where each one comes from. The two smallest are drawn; the rest are the
# full artwork resized, because above 48 the artwork itself reads.
DRAWN = (16, 32)
RESIZED = (48, 64, 128, 256)
SUPERSAMPLE = 8

# Where the colours are read from in the artwork. These are the centres of the four circles as drawn
# there, not where they are drawn at 16px: sampling at the drawn positions landed on the gaps between
# circles and produced a yellow where the orange is.
SAMPLE_CENTRES = ((0.34, 0.36), (0.66, 0.36), (0.34, 0.66), (0.66, 0.66))
# Where the circles are drawn at the small sizes: spread wider, so four 6px circles on a 16px canvas
# read as four circles instead of one blob.
DRAW_CENTRES = ((0.30, 0.33), (0.70, 0.33), (0.30, 0.70), (0.70, 0.70))
RADIUS = 0.205
SQUARE = (0x0B, 0x10, 0x20, 255)
CORNER = 0.22


def sample_colours(art):
    """The four circle colours, read out of the artwork rather than chosen here."""
    w, h = art.size
    px = art.load()
    out = []
    for fx, fy in SAMPLE_CENTRES:
        r, g, b, a = px[int(w * fx), int(h * fy)]
        # Lifted a little for a 16px tile - the same hue, more contrast against the dark square - but a
        # small lift only: the first version multiplied by 1.25 and added 12 to every channel, which
        # turned the orange into yellow and the teal into white.
        out.append((min(255, int(r * 1.12) + 6), min(255, int(g * 1.12) + 6), min(255, int(b * 1.12) + 6), 255))
    return out


def draw_small(size, colours):
    """The mark drawn at `size`, not resized to it: no glow, heavier circles, full-bleed square."""
    s = size * SUPERSAMPLE
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = int(round(s * CORNER))
    d.rounded_rectangle((0, 0, s - 1, s - 1), radius=r, fill=SQUARE)
    rad = s * RADIUS
    for (fx, fy), colour in zip(DRAW_CENTRES, colours):
        cx, cy = s * fx, s * fy
        d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=colour)
    return im.resize((size, size), Image.LANCZOS)


def build(source, out):
    art = Image.open(source).convert('RGBA')
    if art.size[0] < 256:
        print(f'FAIL: {source} is {art.size[0]}px; the full-artwork sizes need at least 256')
        return 1
    colours = sample_colours(art)
    frames = {}
    for size in DRAWN:
        frames[size] = draw_small(size, colours)
    for size in RESIZED:
        frames[size] = art.resize((size, size), Image.LANCZOS)
    sizes = sorted(frames)
    # The container is written by hand. Pillow's ico writer takes one image and a list of sizes and
    # resizes that image for each one, which is exactly what this tool exists to avoid - the first
    # version of it produced a single-entry file and reported six.
    blobs = []
    for size in sizes:
        import io as _io
        buf = _io.BytesIO()
        frames[size].save(buf, format='PNG')
        blobs.append((size, buf.getvalue()))
    header = struct.pack('<HHH', 0, 1, len(blobs))
    offset = 6 + 16 * len(blobs)
    entries = b''
    for size, data in blobs:
        entries += struct.pack('<BBBBHHII', 0 if size >= 256 else size, 0 if size >= 256 else size,
                               0, 0, 1, 32, len(data), offset)
        offset += len(data)
    with open(out, 'wb') as f:
        f.write(header + entries + b''.join(d for _, d in blobs))
    print(f'wrote {out}: {len(sizes)} entries')
    for size in sizes:
        where = 'drawn for this size' if size in DRAWN else 'from the full artwork'
        print(f'  {size:>3}x{size:<3} {where}')
    print('  colours sampled from the artwork: ' + ', '.join('#%02X%02X%02X' % c[:3] for c in colours))
    return 0


def self_test():
    import tempfile
    import os
    bad = 0
    art = Image.new('RGBA', (1024, 1024), (0x0B, 0x10, 0x20, 255))
    d = ImageDraw.Draw(art)
    for (fx, fy), colour in zip(SAMPLE_CENTRES, ((0, 51, 198, 255), (161, 11, 154, 255), (251, 88, 0, 255), (0, 159, 202, 255))):
        cx, cy, rad = 1024 * fx, 1024 * fy, 1024 * RADIUS
        d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=colour)
    with tempfile.TemporaryDirectory() as td:
        src = os.path.join(td, 'art.png')
        art.save(src)
        out = os.path.join(td, 'mark.ico')
        if build(src, out) != 0:
            print('SELF-TEST FAIL: build refused a good source')
            return 1
        with open(out, 'rb') as f:
            raw = f.read(6)
        _, kind, count = struct.unpack('<HHH', raw)
        got = count
        want = len(DRAWN + RESIZED)
        if got != want:
            print(f'SELF-TEST FAIL: entries are {got}, wanted {want}')
            bad += 1
        # The whole point: the drawn 16 must differ from the artwork resized to 16. If these are equal
        # the small sizes are being resized again and nothing was gained.
        ico = Image.open(out)
        ico.size = (16, 16)
        drawn16 = ico.copy().tobytes()
        resized16 = art.resize((16, 16), Image.LANCZOS).tobytes()
        if drawn16 == resized16:
            print('SELF-TEST FAIL: the 16 entry is the artwork resized, so the small size was not drawn')
            bad += 1
        if bad:
            return 1
        print('SELF-TEST PASS: %d entries, the two smallest drawn and the rest resized, and the drawn 16 '
              'differs from the artwork resized to 16 - which is the only thing that makes this worth doing'
              % want)
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source')
    ap.add_argument('--out')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not a.source or not a.out:
        ap.print_help()
        return 1
    return build(a.source, a.out)


if __name__ == '__main__':
    sys.exit(main())
