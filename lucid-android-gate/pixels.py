#!/usr/bin/env python3
"""Read the overlay out of a screenshot, because the overlay has no text nodes.

The island's pill is drawn on a Canvas with no contentDescription anywhere in the app, so a
uiautomator dump cannot see it: every assertion about what the pill says has to come from pixels.
This prints numbers a shell can branch on, and never a guess.

usage:
  pixels.py colors <png> <x> <y> <w> <h>      distinct colours in the region, and the most common
  pixels.py diff   <a.png> <b.png> <x> <y> <w> <h>   share of pixels that differ between two shots
  pixels.py size   <png>                      image width and height

Exit 0 with a number on stdout; exit 3 when the image cannot be read (COULD-NOT-RUN, never a pass).
"""
import sys
import warnings

def load(path):
    from PIL import Image
    # A library deprecation warning on stderr is not a reading. On 2026-12-10 Pillow's
    # "Image.Image.getdata is deprecated" line was captured into the gate's colour note, the gate looked
    # for a leading number, found none, and reported "the idle pill region has only 0 distinct colour(s),
    # so it reads as blank" - a product failure invented out of a warning. Nothing here may print to
    # stderr for a reading that succeeded.
    warnings.filterwarnings('ignore', category=DeprecationWarning)
    return Image.open(path).convert('RGB')

def pixel_list(im):
    # Pillow 12 deprecates getdata in favour of get_flattened_data; both exist in the versions the
    # runners carry, so ask for the new one and fall back rather than pinning either.
    getter = getattr(im, 'get_flattened_data', None) or im.getdata
    return list(getter())

def main(argv):
    if len(argv) < 3:
        print('usage: pixels.py colors|diff|size ...', file=sys.stderr)
        return 2
    cmd = argv[1]
    try:
        if cmd == 'size':
            im = load(argv[2])
            print('%d %d' % im.size)
            return 0
        if cmd == 'colors':
            png, x, y, w, h = argv[2], *map(int, argv[3:7])
            # An empty region is not a blank region: it is nothing to read, and saying "0 distinct" about
            # it turns a bad rectangle into a product failure.
            if w <= 0 or h <= 0:
                print('COULD-NOT-RUN: the region to read is %dx%d at %d,%d, which has no pixels in it' % (w, h, x, y))
                return 3
            im = load(png).crop((x, y, x + w, y + h))
            counts = {}
            for px in pixel_list(im):
                counts[px] = counts.get(px, 0) + 1
            if not counts:
                print('COULD-NOT-RUN: the region %dx%d at %d,%d read no pixel at all' % (w, h, x, y))
                return 3
            top = max(counts.items(), key=lambda kv: kv[1])
            print('%d distinct, most common %s x%d of %d' % (len(counts), top[0], top[1], w * h))
            return 0
        if cmd == 'diff':
            a, b = argv[2], argv[3]
            x, y, w, h = map(int, argv[4:8])
            ia, ib = load(a).crop((x, y, x + w, y + h)), load(b).crop((x, y, x + w, y + h))
            pa, pb = pixel_list(ia), pixel_list(ib)
            if len(pa) != len(pb):
                print('COULD-NOT-RUN: the two shots are different sizes')
                return 3
            n = sum(1 for u, v in zip(pa, pb) if u != v)
            print('%d of %d pixels differ (%.1f%%)' % (n, len(pa), 100.0 * n / max(1, len(pa))))
            return 0
    except ImportError:
        print('COULD-NOT-RUN: pillow is not installed, so no pixel could be read')
        return 3
    except Exception as e:
        print('COULD-NOT-RUN: %s' % e)
        return 3
    print('usage: pixels.py colors|diff|size ...', file=sys.stderr)
    return 2

if __name__ == '__main__':
    sys.exit(main(sys.argv))
