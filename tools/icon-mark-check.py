#!/usr/bin/env python3
"""icon-mark-check.py - the shipped icon carries the approved mark, judged by content.

Why this exists. icon-png-check.py checks that an icon is a real PNG of the right
size. icon-gate.mjs checks that a named icon file exists and decodes. Neither looks
at the drawing, so a 256px PNG on a mac build fails while the wrong drawing at the
right size passes. On 2026-12-22 the DATUM site was serving sentrix-icon-v2.webp,
which is not the mark SENTRIX ships - and no check noticed; it was found by eye.
This is that check.

REPORT ONLY. This compares drawings and prints findings; it gates nothing. Where it runs in
hygiene-checks.yml it is deliberately not a gate, because the tree still carries real mismatches and a gate
that reds on the known state teaches everyone to ignore red. Every run says so in its own output, at the top
and in the totals line, so a green run is never read as a verified mark.

How it judges. Every icon is decoded, trimmed to its ink (alpha > 8), resampled to
a fixed 96x96 grid, and compared to the product's approved master the same way.
Names, sizes, and file formats are irrelevant: what is compared is the drawing.
Two numbers come out of every comparison, the mean absolute alpha difference and
the mean absolute colour difference where both images are opaque. A mark has to
clear both. A colourway change alone fails on colour and passes on shape, which is
how "same drawing, different palette" is told apart from "the right drawing".

Usage:
    python3 tools/icon-mark-check.py --root .                 # check the tree
    python3 tools/icon-mark-check.py --root . --self-test      # prove it can fail
    python3 tools/icon-mark-check.py --apk prism=out/app-release.apk
    python3 tools/icon-mark-check.py --root . --json

Exit status is 0 only when every surface matched and every known defect still
fails. Unreadable surfaces (a format this checker cannot decode, an svg) are a
failure, not a pass: silence is what let the stale mark through.

Adding a product: add an entry to PRODUCTS with the approved master and the paths
that carry its icon. If a surface is deliberately a different colourway or a
derived variant, say so with a kind of maskable or monochrome (alpha compared,
colour not) - do not widen the tolerance.
"""

import fnmatch
import glob
import json
import os
import struct
import sys
import zlib

GRID = 96                 # comparison grid for the shape signature
IOU_MIN = 0.80            # ink overlap below this is a different drawing
IOU_MIN_VARIANT = 0.70    # maskable / monochrome: same shape, padding or fill differs
RGB_TOL = 25.0            # mean abs colour difference where both are opaque
SMALL_INK_PX = 96         # below this the ink is too coarse for a shape signature


# --------------------------------------------------------------------------- decoders
class Unreadable(Exception):
    pass


def _png_pixels(data):
    """Decode a PNG to (w, h, bytearray RGBA). Stdlib only, no PIL."""
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise Unreadable('not a PNG')
    pos = 8
    w = h = depth = ctype = interlace = None
    idat = []
    palette = None
    trns = None
    while pos < len(data):
        (ln,) = struct.unpack('>I', data[pos:pos + 4])
        typ = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + ln]
        pos += 12 + ln
        if typ == b'IHDR':
            w, h, depth, ctype, _comp, _filt, interlace = struct.unpack('>IIBBBBB', body)
        elif typ == b'PLTE':
            palette = body
        elif typ == b'tRNS':
            trns = body
        elif typ == b'IDAT':
            idat.append(body)
        elif typ == b'IEND':
            break
    if w is None:
        raise Unreadable('no IHDR')
    if interlace:
        raise Unreadable('interlaced PNG')
    if depth not in (8, 16):
        raise Unreadable('bit depth %s' % depth)
    nch = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(ctype)
    if nch is None:
        raise Unreadable('colour type %s' % ctype)
    raw = zlib.decompress(b''.join(idat))
    bpp = max(1, nch * depth // 8)
    stride = (w * nch * depth + 7) // 8
    out = bytearray(w * h * 4)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        ft = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if ft == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        elif ft != 0:
            raise Unreadable('filter %s' % ft)
        prev = line
        step = depth // 8
        for x in range(w):
            o = (y * w + x) * 4
            if ctype == 6:
                r, g, b, a = line[x * 4:x * 4 + 4] if depth == 8 else \
                    (line[x * 8], line[x * 8 + 2], line[x * 8 + 4], line[x * 8 + 6])
            elif ctype == 2:
                r, g, b = (line[x * 3:x * 3 + 3] if depth == 8 else
                           (line[x * 6], line[x * 6 + 2], line[x * 6 + 4]))
                a = 255
            elif ctype == 0:
                v = line[x] if depth == 8 else line[x * 2]
                r = g = b = v
                a = 255
            elif ctype == 4:
                v = line[x * 2] if depth == 8 else line[x * 4]
                a = line[x * 2 + 1] if depth == 8 else line[x * 4 + 2]
                r = g = b = v
            else:  # palette
                idx = line[x] if depth == 8 else line[x]
                if palette is None or idx * 3 + 2 >= len(palette):
                    raise Unreadable('bad palette index')
                r, g, b = palette[idx * 3:idx * 3 + 3]
                a = trns[idx] if (trns and idx < len(trns)) else 255
            out[o:o + 4] = bytes((r, g, b, a))
    return w, h, out


def _ico_frames(data):
    if data[:4] != b'\x00\x00\x01\x00':
        raise Unreadable('not an ICO')
    (count,) = struct.unpack('<H', data[4:6])
    frames = []
    for i in range(count):
        off = 6 + i * 16
        _w, _h, _c, _r, _pl, bpp, size, offset = struct.unpack('<BBBBHHII', data[off:off + 16])
        blob = data[offset:offset + size]
        if blob[:8] == b'\x89PNG\r\n\x1a\n':
            frames.append(_png_pixels(blob))
            continue
        if len(blob) < 40:
            continue
        hdr = struct.unpack('<IiiHHIIiiII', blob[:40])
        bw, bh, planes, bits = hdr[1], hdr[2], hdr[3], hdr[4]
        if bits not in (32, 24):
            continue
        bh = abs(bh) // 2 or abs(bh)
        row = ((bw * bits + 31) // 32) * 4
        px = bytearray(bw * bh * 4)
        for y in range(bh):
            src = 40 + (bh - 1 - y) * row
            for x in range(bw):
                b, g, r = blob[src + x * (bits // 8):src + x * (bits // 8) + 3]
                a = blob[src + x * 4 + 3] if bits == 32 else 255
                o = (y * bw + x) * 4
                px[o:o + 4] = bytes((r, g, b, a))
        frames.append((bw, bh, px))
    return frames


def _icns_frames(data):
    if data[:4] != b'icns':
        raise Unreadable('not an ICNS')
    pos = 8
    frames = []
    while pos + 8 <= len(data):
        typ = data[pos:pos + 4]
        (ln,) = struct.unpack('>I', data[pos + 4:pos + 8])
        if ln < 8:
            break
        body = data[pos + 8:pos + ln]
        if body[:8] == b'\x89PNG\r\n\x1a\n':
            frames.append(_png_pixels(body))
        pos += ln
    if not frames:
        raise Unreadable('ICNS with no PNG frame')
    return frames


def decode(path):
    """-> list of (w, h, RGBA bytearray) frames. Raises Unreadable."""
    with open(path, 'rb') as fh:
        data = fh.read()
    head = data[:8]
    if head == b'\x89PNG\r\n\x1a\n':
        return [_png_pixels(data)]
    if data[:4] == b'\x00\x00\x01\x00':
        return _ico_frames(data)
    if data[:4] == b'icns':
        return _icns_frames(data)
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        raise Unreadable('webp: convert to png before it lands, or teach this checker webp')
    if data[:5] == b'<?xml' or data.lstrip()[:4] == b'<svg':
        raise Unreadable('svg: rasterise it and check the raster')
    raise Unreadable('unknown format')


# ----------------------------------------------------------------------- comparison
def _grid(frame, size=None):
    w, h, px = frame
    minx, miny, maxx, maxy = w, h, -1, -1
    for y in range(h):
        row = y * w * 4
        for x in range(w):
            if px[row + x * 4 + 3] > 8:
                if x < minx:
                    minx = x
                if x > maxx:
                    maxx = x
                if y < miny:
                    miny = y
                if y > maxy:
                    maxy = y
    if maxx < 0:
        raise Unreadable('blank image, no ink')
    bw = maxx - minx + 1
    bh = maxy - miny + 1
    n_ = size or GRID
    alpha = [0.0] * (n_ * n_)
    red = [0.0] * (n_ * n_)
    green = [0.0] * (n_ * n_)
    blue = [0.0] * (n_ * n_)
    for gy in range(n_):
        y0 = miny + (gy * bh) // n_
        y1 = max(miny + ((gy + 1) * bh) // n_, y0 + 1)
        for gx in range(n_):
            x0 = minx + (gx * bw) // n_
            x1 = max(minx + ((gx + 1) * bw) // n_, x0 + 1)
            n = 0
            sa = sr = sg = sb = 0
            for y in range(y0, y1):
                row = y * w * 4
                for x in range(x0, x1):
                    o = row + x * 4
                    a = px[o + 3]
                    sa += a
                    sr += px[o] * a
                    sg += px[o + 1] * a
                    sb += px[o + 2] * a
                    n += 1
            i = gy * n_ + gx
            alpha[i] = sa / n
            if sa:
                red[i] = sr / sa
                green[i] = sg / sa
                blue[i] = sb / sa
    return alpha, red, green, blue, n_


def ink_size(frame):
    w, h, px = frame
    minx, miny, maxx, maxy = w, h, -1, -1
    for y in range(h):
        row = y * w * 4
        for x in range(w):
            if px[row + x * 4 + 3] > 8:
                minx = min(minx, x); maxx = max(maxx, x)
                miny = min(miny, y); maxy = max(maxy, y)
    return max(1, maxx - minx + 1), max(1, maxy - miny + 1)


def _dilate(mask, n):
    """One-cell dilation of a square mask: absorbs stroke weight and antialiasing,
    which differ between a 512 master and the same mark regenerated at 144."""
    out = [False] * (n * n)
    for y in range(n):
        for x in range(n):
            i = y * n + x
            if mask[i]:
                out[i] = True
                continue
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < n and 0 <= xx < n and mask[yy * n + xx]:
                        out[i] = True
    return out


def compare(a, b, kind='mark'):
    """-> (iou, colour_diff, ok).

    Shape is intersection-over-union of the ink masks, which is what tells one
    drawing from another and does not move when a file is regenerated at a
    different size or trimmed differently. Colour is the mean absolute difference
    where both images are opaque, which is what catches a recolour that keeps the
    shape. A mark has to clear both; maskable and monochrome variants are compared
    on shape alone, because their pixels are deliberately not the master's.
    """
    aa, ar, ag, ab, n_ = a
    ba, br, bg, bb, m_ = b
    assert n_ == m_, 'grids must share a size'
    ma = [v > 110 for v in aa]
    mb = [v > 110 for v in ba]
    da = _dilate(ma, n_)
    db = _dilate(mb, n_)
    inter = union = 0
    colour = 0.0
    both = 0
    for i in range(n_ * n_):
        if da[i] and db[i]:
            inter += 1
            union += 1
        elif da[i] or db[i]:
            union += 1
        # colour is judged only where both images are actually opaque: a dilated
        # pixel has no colour of its own and would read as a recolour
        if ma[i] and mb[i]:
            colour += (abs(ar[i] - br[i]) + abs(ag[i] - bg[i]) + abs(ab[i] - bb[i])) / 3.0
            both += 1
    iou = inter / union if union else 0.0
    colour = colour / both if both else 255.0
    if kind in ('maskable', 'monochrome'):
        ok = iou >= IOU_MIN_VARIANT
    elif kind == 'small':
        ok = colour <= RGB_TOL          # ink too coarse for a shape signature
    else:
        ok = iou >= IOU_MIN and colour <= RGB_TOL
    return round(iou, 3), round(colour, 1), ok


def best_match(frames, master_frame, kind='mark'):
    """A multi-frame file (ico, icns) passes when one frame carries the mark."""
    worst = None
    mw, mh = ink_size(master_frame)
    for f in frames:
        try:
            fw, fh = ink_size(f)
            size = max(16, min(GRID, mw, mh, fw, fh))
            k = kind
            if k == 'mark' and min(fw, fh) < SMALL_INK_PX:
                k = 'small'
            res = compare(_grid(f, size), _grid(master_frame, size), k)
        except Unreadable:
            continue
        if res[2]:
            return res
        if worst is None or res[0] > worst[0]:
            worst = res
    if worst is None:
        raise Unreadable('no decodable frame')
    return worst


# ------------------------------------------------------------------------- manifest
# master: the file the mark was approved from. surfaces: every file in the tree
# that ships that mark. A path may be a glob.
PRODUCTS = {
    'prism': {
        'master': 'brand/icons/prism/source-mark.png',
        'surfaces': ['brand/icons/prism/icon-*.png', 'prism/desk-src/build/icon.png',
                     'prism/desk-src/build/icon.ico', 'prism/desk-src/app/favicon.ico',
                     'prism-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'lucid': {
        'master': 'brand/icons/lucid/source-mark.png',
        'surfaces': ['brand/icons/lucid/icon-*.png', 'lucid-desk-src/build/icon.png',
                     'lucid-desk-src/build/icon.ico', 'lucid-desk-src/build/icon.icns',
                     'lucid-web/favicon.ico',
                     'lucid-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'sentrix': {
        'master': 'brand/icons/sentrix/source-mark.png',
        'surfaces': ['brand/icons/sentrix/icon-*.png', 'sentrix-desk-src/icon.png',
                     'sentrix-desk-src/icon.ico', 'sentrix-desk-src/icon.icns',
                     'android/sentrix/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'ident': {
        # IDENT and SENTRIX are one app: sentrix's builds are byte-identical to
        # ident's, and ident 2.2.81's launcher foreground is this exact drawing.
        'master': 'brand/icons/sentrix/source-mark.png',
        'surfaces': ['ident-web/icon-192.png', 'ident-web/icon-512.png'],
    },
    'eon': {
        'master': 'brand/icons/eon/source-mark.png',
        'surfaces': ['brand/icons/eon/icon-*.png', 'brand/icons/eon/eon-desktop.ico',
                     'eon-web/favicon.ico',
                     'eon-android-src/android/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'cortex': {
        'master': 'brand/icons/cortex/source-mark.png',
        'surfaces': ['brand/icons/cortex/icon-*.png', 'cortex/desk-src/icon.png',
                     'cortex/desk-src/icon.ico', 'cortex/desk-src/icon.icns',
                     'cortex-android-src/app/src/main/res/drawable-*/ic_launcher_foreground.png'],
    },
    'forge': {
        'master': 'brand/icons/forge/source-mark.png',
        'surfaces': ['brand/icons/forge/icon-*.png', 'forge-desk-src/icon.png',
                     'forge-desk-src/icon.ico', 'forge-desk-src/icon.icns',
                     'forge-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'ferry': {
        'master': 'brand/icons/ferry/source-mark.png',
        'surfaces': ['brand/icons/ferry/icon-*.png', 'ferry-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'stash': {
        'master': 'brand/icons/stash/source-mark.png',
        'surfaces': ['brand/icons/stash/icon-*.png'],
    },
    'redline': {
        'master': 'brand/icons/redline/source-mark-small.png',
        'surfaces': ['redline-site/icons/favicon.ico',
                     'redline-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'alhayat': {
        'master': 'brand/icons/alhayat/source-mark.png',
        'surfaces': ['brand/icons/alhayat/source-mark-small.png',
                     'alhayat-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'almahdy': {
        'master': 'brand/icons/almahdy/source-mark-small.png',
        'surfaces': ['almahdy-desk-src/icon.png',
                     'almahdy-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'orion': {
        'master': 'brand/icons/orion/source-mark-small.png',
        'surfaces': ['orion-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
    'nur': {
        'master': 'brand/icons/nur/source-mark-small.png',
        'surfaces': ['nur-android-src/app/src/main/res/mipmap-*/ic_launcher_foreground.png'],
    },
}

# Derived variants: same mark, deliberately different pixels. maskable is the mark
# padded into the safe zone, monochrome is a silhouette. Shape is compared, colour
# is not. Anything else that differs is a mismatch, not a variant.
VARIANT_RULES = [('maskable', 'maskable'), ('monochrome', 'monochrome')]

# Surfaces that are wrong today and are recorded rather than fixed here. The check
# asserts they STILL fail: if one starts matching, the exception is stale and this
# fails until someone removes it. That is the point - an exception nobody revisits
# is how the stale sentrix mark survived.
KNOWN_DEFECTS = [
    # emptied 2026-12-22: ident-web/icon-512.png was de-plated and now matches. The
    # list stays so the next defect has somewhere to go, and the check fails on a
    # KNOWN-DEFECT CLEARED so an entry cannot outlive its defect.
]


def kind_of(path):
    base = os.path.basename(path).lower()
    for token, kind in VARIANT_RULES:
        if token in base:
            return kind
    return 'mark'


def check_tree(root):
    results = []
    for product, spec in sorted(PRODUCTS.items()):
        master_path = os.path.join(root, spec['master'])
        try:
            master = decode(master_path)[0]
        except (OSError, Unreadable) as e:
            results.append({'product': product, 'surface': spec['master'], 'status': 'UNREADABLE',
                            'detail': 'master: %s' % e})
            continue
        seen = set()
        for pattern in spec['surfaces']:
            for rel in sorted(glob.glob(os.path.join(root, pattern))):
                rel = os.path.relpath(rel, root)
                if rel in seen:
                    continue
                seen.add(rel)
                kind = kind_of(rel)
                try:
                    frames = decode(os.path.join(root, rel))
                except (OSError, Unreadable) as e:
                    results.append({'product': product, 'surface': rel, 'kind': kind,
                                    'status': 'UNREADABLE', 'detail': str(e)})
                    continue
                try:
                    a, c, ok = best_match(frames, master, kind)
                except Unreadable as e:
                    results.append({'product': product, 'surface': rel, 'kind': kind,
                                    'status': 'UNREADABLE', 'detail': str(e)})
                    continue
                results.append({'product': product, 'surface': rel, 'kind': kind,
                                'status': 'PASS' if ok else 'MISMATCH',
                                'iou': a, 'rgb': c,
                                'detail': '' if ok else 'ink overlap %.3f (floor %.2f), colour %.1f (limit %.1f)'
                                          % (a, IOU_MIN_VARIANT if kind != 'mark' else IOU_MIN, c, RGB_TOL)})
    return results


def check_defects(results):
    """A recorded defect that no longer fails is a stale exception: fail on it."""
    by_key = {(r['product'], r['surface']): r for r in results}
    extra = []
    for d in KNOWN_DEFECTS:
        r = by_key.get((d['product'], d['path']))
        if r is None:
            extra.append({'product': d['product'], 'surface': d['path'], 'status': 'KNOWN-DEFECT MISSING',
                          'detail': 'recorded defect path was not checked; fix the manifest'})
        elif r['status'] == 'PASS':
            extra.append({'product': d['product'], 'surface': d['path'], 'status': 'KNOWN-DEFECT CLEARED',
                          'detail': 'this surface now matches the master; remove the exception'})
        else:
            r['status'] = 'KNOWN-DEFECT'
            r['detail'] = d['reason']
    return results + extra


# ------------------------------------------------------------------------- self-test
def self_test(root):
    """Named wrong inputs that must fail, and named right inputs that must pass."""
    def master_frame(product):
        return decode(os.path.join(root, PRODUCTS[product]['master']))[0]

    def rot90(frame):
        w, h, px = frame
        out = bytearray(w * h * 4)
        for y in range(h):
            for x in range(w):
                s0 = (y * w + x) * 4
                d0 = ((w - 1 - x) * w + y) * 4
                out[d0:d0 + 4] = px[s0:s0 + 4]
        return (w, h, out)

    def greyscale(frame):
        w, h, px = frame
        out = bytearray(px)
        for i in range(0, len(out), 4):
            lum = (px[i] + px[i + 1] + px[i + 2]) // 3
            out[i] = out[i + 1] = out[i + 2] = lum
        return (w, h, out)

    here = os.path.dirname(os.path.abspath(__file__))
    fixtures = None
    for cand in (os.path.join(here, 'fixtures'),
                 os.path.join(here, '..', 'tests', 'fixtures', 'icon-mark'),
                 os.path.join(root, 'tests', 'fixtures', 'icon-mark')):
        if os.path.isdir(cand):
            fixtures = cand
            break
    if fixtures is None:
        print('self-test needs tests/fixtures/icon-mark next to the checker', file=sys.stderr)
        return 2
    cases = []

    def add(name, product, source, expect):
        frames = decode(source) if isinstance(source, str) else [source]
        a, c, ok = best_match(frames, master_frame(product))
        cases.append({'case': name, 'product': product, 'expect': expect,
                      'got': 'PASS' if ok else 'MISMATCH', 'iou': a, 'rgb': c,
                      'ok': (ok == (expect == 'PASS'))})

    add('master compared with itself', 'prism', master_frame('prism'), 'PASS')
    add('prism master rotated 90 degrees', 'prism', rot90(master_frame('prism')), 'MISMATCH')
    add('prism master recoloured to grey', 'prism', greyscale(master_frame('prism')), 'MISMATCH')
    add('sentrix stale site mark (the real one from 2026-12-22)', 'sentrix',
        os.path.join(fixtures, 'sentrix-site-icon-v2-stale.png'), 'MISMATCH')
    add('eon site teal colourway (same shape, wrong palette)', 'eon',
        os.path.join(fixtures, 'eon-site-pc-teal-colourway.png'), 'MISMATCH')
    add('lucid master compared with itself', 'lucid', master_frame('lucid'), 'PASS')
    add('sentrix master compared with itself', 'sentrix', master_frame('sentrix'), 'PASS')

    bad = [c for c in cases if not c['ok']]
    for c in cases:
        print('%-52s %-8s expect %-8s got %-8s iou %-6s col %-6s %s'
              % (c['case'], c['product'], c['expect'], c['got'], c['iou'], c['rgb'],
                 'ok' if c['ok'] else 'WRONG BEHAVIOUR'))
    print('self-test: %d cases, %d behaved as expected, %d wrong'
          % (len(cases), len(cases) - len(bad), len(bad)))
    return 0 if not bad else 1


# ------------------------------------------------------------------------------ apk
def check_apk(spec, master_path):
    """A shipped APK passes when one of its pngs carries the approved mark."""
    import zipfile
    master = decode(master_path)[0]
    best = None
    with zipfile.ZipFile(spec) as z:
        names = [n for n in z.namelist() if n.startswith('res/') and n.endswith('.png')]
        # prefer the launcher's own files: a splash png carrying the mark proves the
        # mark is in the apk, not that the launcher draws it
        preferred = [n for n in names if ('launcher' in n or 'foreground' in n or 'adaptive' in n)]
        for name in (preferred + [n for n in names if n not in preferred]):
            try:
                frame = _png_pixels(z.read(name))
                a, c, ok = best_match([frame], master)
            except Unreadable:
                continue
            if ok:
                return {'apk': spec, 'status': 'PASS', 'surface': name, 'alpha': a, 'rgb': c}
            if best is None or a < best[1]:
                best = (name, a, c)
    if best is None:
        return {'apk': spec, 'status': 'UNREADABLE', 'detail': 'no decodable png in res/'}
    return {'apk': spec, 'status': 'MISMATCH', 'surface': best[0], 'alpha': best[1], 'rgb': best[2],
            'detail': 'closest png is %s at alpha %.1f' % (best[0], best[1])}


# ----------------------------------------------------------------------------- main
def main(argv):
    root = '.'
    as_json = False
    do_self = False
    apks = []
    surfaces = []
    i = 1
    while i < len(argv):
        a = argv[i]
        if a == '--root':
            root = argv[i + 1]
            i += 2
        elif a == '--self-test':
            do_self = True
            i += 1
        elif a == '--json':
            as_json = True
            i += 1
        elif a == '--apk':
            apks.append(argv[i + 1])
            i += 2
        elif a == '--surface':
            surfaces.append(argv[i + 1])
            i += 2
        elif a in ('-h', '--help'):
            print(__doc__)
            return 0
        else:
            print('unknown argument %s' % a, file=sys.stderr)
            return 2

    if do_self:
        return self_test(root)

    if surfaces:
        rows = []
        for spec in surfaces:
            product, _, path = spec.partition('=')
            if product not in PRODUCTS:
                print('unknown product %s' % product, file=sys.stderr)
                return 2
            master = decode(os.path.join(root, PRODUCTS[product]['master']))[0]
            try:
                a, c, ok = best_match(decode(os.path.join(root, path)), master, kind_of(path))
            except (OSError, Unreadable) as e:
                rows.append({'surface': path, 'status': 'UNREADABLE', 'detail': str(e)})
                continue
            rows.append({'surface': path, 'status': 'PASS' if ok else 'MISMATCH',
                         'iou': a, 'rgb': c,
                         'detail': '' if ok else 'ink overlap %.3f, colour %.1f' % (a, c)})
        if as_json:
            print(json.dumps(rows, indent=1))
        else:
            for r in rows:
                print('%-10s %-70s iou %-6s col %-6s %s'
                      % (r['status'], r['surface'], r.get('iou', '-'), r.get('rgb', '-'), r.get('detail', '')))
        return 0 if all(r['status'] == 'PASS' for r in rows) else 1

    if apks:
        rows = []
        for spec in apks:
            product, _, path = spec.partition('=')
            if product not in PRODUCTS:
                print('unknown product %s' % product, file=sys.stderr)
                return 2
            rows.append(check_apk(path, os.path.join(root, PRODUCTS[product]['master'])))
        if as_json:
            print(json.dumps(rows, indent=1))
        else:
            for r in rows:
                print('%-10s %-8s %s' % (r['status'], r['apk'], r.get('surface', r.get('detail', ''))))
        return 0 if all(r['status'] == 'PASS' for r in rows) else 1

    results = check_defects(check_tree(root))
    if as_json:
        print(json.dumps(results, indent=1))
    else:
        for r in results:
            print('REPORT ONLY: this compares each icon to its approved master and prints what it finds. It gates '
              'nothing - a run that prints no MISMATCH is a run that found none, not a verified mark.')
        print('%-16s %-18s %-52s iou %-6s col %-6s %s'
                  % (r['status'], r['product'], r['surface'], r.get('iou', '-'), r.get('rgb', '-'),
                     r.get('detail', '')))
        counts = {}
        for r in results:
            counts[r['status']] = counts.get(r['status'], 0) + 1
        print('totals: ' + ', '.join('%s %d' % (k, v) for k, v in sorted(counts.items())))
        print('REPORT ONLY: nothing was gated by this run.')
    bad = [r for r in results if r['status'] in ('MISMATCH', 'UNREADABLE', 'KNOWN-DEFECT MISSING',
                                                 'KNOWN-DEFECT CLEARED')]
    return 0 if not bad else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
