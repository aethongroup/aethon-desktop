"""Assert the Sentrix opening cover from the app's own log and from the emulator's pixels.

Run after the launch capture: python3 sxa229/gate-cover.py ev
ev/ must hold f1.png..f10.png (shot during launch), after.png (app settled) and cover.log
(the SentrixCover logcat lines).

Fails when the cover was never attached above the WebView, when it left on the 8 s backstop instead
of the page's paint report, when no frame shows the mark while loading, or when the cover's fill and
the page's own background differ at the same spot - a colour seam is as visible as a missing mark.
"""
import glob
import re
import sys
from PIL import Image

EV = sys.argv[1] if len(sys.argv) > 1 else "ev"
log = open(EV + "/cover.log", encoding="utf-8", errors="replace").read()
problems = []

if "cover attached above the app" not in log:
    problems.append('no "cover attached above the app" line: the cover was never added above the WebView')

m = re.search(r"cover removed at (\d+) ms, the page reported its paint", log)
if not m:
    problems.append('no "cover removed at N ms, the page reported its paint" line: the cover did not leave on the page report')
else:
    ms = int(m.group(1))
    print("cover removed on the page report at %d ms" % ms)
    if ms >= 8000:
        problems.append("the cover left at %d ms, which is the backstop range" % ms)
if "backstop" in log:
    problems.append("a backstop line is present: the page never reported a paint")


def mark_box(im):
    w, h = im.size
    mw = int(min(w, h) * 0.296)
    mh = int(mw * 311 / 451)
    cx, cy = w // 2, h // 2
    return (cx - mw // 2, cy - mh // 2, cx + mw // 2, cy + mh // 2)


def bright(im):
    crop = im.crop(mark_box(im))
    px = list(crop.getdata())
    return sum(1 for p in px if max(p) > 90), len(px)


frames = sorted(glob.glob(EV + "/f*.png"), key=lambda p: int(re.search(r"f(\d+)", p).group(1)))
best = (0, None)
for f in frames:
    try:
        im = Image.open(f).convert("RGB")
    except Exception:
        continue
    b, total = bright(im)
    print("%s %s bright %d/%d corner %s" % (f, im.size, b, total, im.getpixel((8, 8))))
    if b > best[0]:
        best = (b, f)

if best[1] is None or best[0] < 500:
    problems.append("no frame shows the mark while loading (best %d bright pixels)" % best[0])
else:
    print("mark visible during load in %s with %d bright pixels" % (best[1], best[0]))

try:
    after = Image.open(EV + "/after.png").convert("RGB")
except Exception as e:
    problems.append("no after.png: %s" % e)
    after = None

if after is not None and best[1]:
    cover_corner = Image.open(best[1]).convert("RGB").getpixel((8, 8))
    app_corner = after.getpixel((8, 8))
    print("corner colour: cover %s, app %s" % (cover_corner, app_corner))
    if max(abs(a - b) for a, b in zip(cover_corner, app_corner)) > 2:
        problems.append("colour seam: cover fill %s vs app background %s" % (cover_corner, app_corner))

if problems:
    print("\nFAIL")
    for p in problems:
        print("  -", p)
    sys.exit(1)
print("\nPASS: cover attached above the app, removed on the page report, mark on screen, no colour seam")
