#!/usr/bin/env python3
"""Compare the icon on a built setup file with the brand's own .ico.

    seal-check.py --exe AlHayat-Setup.exe --ico brand/alhayat.ico --extracted extracted-icon.png

Exit 0 when they match, 1 when the file carries a different mark, 3 when the comparison could not run at all - a
missing Pillow, an .ico with no frames, an image that will not open. 3 and 1 are different answers: "the file is wrong"
and "nobody looked" are not the same sentence, and a traceback in a log reads as neither.
"""
import argparse, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--exe', required=True)
    ap.add_argument('--ico', required=True)
    ap.add_argument('--extracted', required=True)
    ap.add_argument('--max-mean-difference', type=float, default=12.0)
    a = ap.parse_args()
    try:
        from PIL import Image, ImageChops
    except Exception as e:
        print('COULD-NOT-RUN: the comparison needs Pillow (%s), so nothing here says what icon the file carries' % e)
        return 3
    try:
        ico = Image.open(a.ico)
        sizes = sorted(ico.info.get('sizes') or [])
        got = Image.open(a.extracted).convert('RGB')
        # COMPARE LIKE WITH LIKE. The extracted icon is one frame of the file's own .ico resource; comparing it with a
        # 256px frame scaled down to 32 invents a difference that is only resampling - measured 25.2 of 255 on a file
        # whose 32px frame is the mark exactly. The frame at the extracted size is the one the resource holds.
        if sizes and got.size in sizes:
            best = got.size
        elif sizes:
            best = min(sizes, key=lambda sz: abs(sz[0] - got.size[0]))
            print('note: the .ico has no %dx%d frame; comparing the %dx%d frame' % (got.size[0], got.size[1], best[0], best[1]))
        else:
            best = ico.size
        ico.size = best
        ref = ico.convert('RGB')
    except Exception as e:
        print('COULD-NOT-RUN: the images could not be opened (%s), so the seal was not compared' % e)
        return 3
    if got.size != ref.size:
        ref = ref.resize(got.size)
    px = list(ImageChops.difference(ref, got).getdata())
    mean = sum(sum(p) for p in px) / (len(px) * 3)
    print('icon: reference %s, extracted %s, mean channel difference %.1f of 255' % (best, got.size, mean))
    if mean > a.max_mean_difference:
        print('FAIL: the icon on %s is not the mark in %s (mean difference %.1f). The file must carry the seal before anyone runs it.'
              % (a.exe, a.ico, mean))
        return 1
    print('PASS: %s carries the mark from %s' % (a.exe, a.ico))
    return 0

if __name__ == '__main__':
    sys.exit(main())
