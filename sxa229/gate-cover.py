"""Assert the Sentrix opening cover from the app's own log and from the emulator's pixels.

Run after the launch capture: python3 sxa229/gate-cover.py ev
ev/ must hold f1.png..f10.png (shot during launch), after.png (app settled), home.png (the launcher,
shot before the launch), focus.log (mCurrentFocus / mFocusedApp / topResumedActivity / mWakefulness
read from the device), start.txt (the am start -W output) and cover.log (the SentrixCover lines).

First it proves the subject: the device says Sentrix is the focused, resumed, awake activity, the
launch reported ok, and the settled frame is not the launcher. A gate that photographs the launcher
and measures it is worse than a gate that fails, because the picture is quoted as evidence - so a
frame identical to home.png is never counted as showing the cover, and no focus evidence is a
failure, not a pass.

Then it fails when the cover was never attached above the WebView, when it left on the 8 s backstop
instead of the page's paint report, when no frame shows the mark while loading, or when the cover's
fill and the page's own background differ at the same spot - a colour seam is as visible as a
missing mark.
"""
import glob
import re
import sys
from PIL import Image

EV = sys.argv[1] if len(sys.argv) > 1 else "ev"
log = open(EV + "/cover.log", encoding="utf-8", errors="replace").read()
problems = []

# --- 1. Is the subject in front? Everything below is measured on these pixels, so this comes first.
try:
    focus = open(EV + "/focus.log", encoding="utf-8", errors="replace").read()
except Exception as e:
    focus = ""
    problems.append("no focus.log: nothing proved the app was in front, so no frame here is evidence (%s)" % e)
if focus:
    print("--- focus")
    for line in focus.strip().splitlines():
        print("   ", line.strip())
    # The log holds a reading before the launch and a reading after it; the last one is the state the
    # frames were taken in.
    cur = re.findall(r"mCurrentFocus=.*", focus)
    if not cur:
        problems.append("focus.log has no mCurrentFocus line, so the focused window is unknown")
    elif "app.sentrix" not in cur[-1]:
        problems.append("the focused window was not Sentrix when the frames were taken: %s" % cur[-1].strip())
    if "app.sentrix" not in focus:
        problems.append("no line of focus.log names app.sentrix")
    if "mWakefulness=Awake" not in focus:
        problems.append("the device was not awake when the frames were taken")

try:
    start = open(EV + "/start.txt", encoding="utf-8", errors="replace").read()
except Exception:
    start = ""
if "Status: ok" not in start:
    problems.append("the launch did not report Status: ok: %r" % start.strip()[:200])
if "app.sentrix/.MainActivity" not in start:
    problems.append("the launch did not report app.sentrix/.MainActivity as the started activity")


def grid_diff(a, b):
    """Mean absolute difference over a coarse grid: enough to tell the launcher from the app."""
    sa, sb = a.resize((32, 32)), b.resize((32, 32))
    pa, pb = list(sa.getdata()), list(sb.getdata())
    return sum(abs(x - y) for p, q in zip(pa, pb) for x, y in zip(p, q)) / (len(pa) * 3)


try:
    home = Image.open(EV + "/home.png").convert("RGB")
except Exception as e:
    home = None
    problems.append("no home.png (the launcher reference): the frames cannot be told apart from the launcher (%s)" % e)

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
launcher_frames = []
for f in frames:
    try:
        im = Image.open(f).convert("RGB")
    except Exception:
        continue
    b, total = bright(im)
    d = grid_diff(im, home) if home is not None else None
    is_launcher = d is not None and d < 6
    print("%s %s bright %d/%d corner %s launcher-diff %s%s" % (
        f, im.size, b, total, im.getpixel((8, 8)),
        "n/a" if d is None else round(d, 1), " (THIS IS THE LAUNCHER)" if is_launcher else ""))
    if is_launcher:
        launcher_frames.append(f)
        continue
    if b > best[0]:
        best = (b, f)

if frames and launcher_frames and len(launcher_frames) == len(frames):
    problems.append("every frame shot during the launch is the launcher: the app never drew before the frames ended")

if best[1] is None or best[0] < 500:
    problems.append("no frame shows the mark while loading (best %d bright pixels)" % best[0])
else:
    print("mark visible during load in %s with %d bright pixels" % (best[1], best[0]))

try:
    after = Image.open(EV + "/after.png").convert("RGB")
except Exception as e:
    problems.append("no after.png: %s" % e)
    after = None

if after is not None and home is not None:
    d = grid_diff(after, home)
    print("after.png vs the launcher: mean difference %.1f" % d)
    if d < 6:
        problems.append("after.png is the launcher, not the app: the gate photographed the wrong subject")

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
print("\nPASS: Sentrix was the focused activity, the cover attached above the app, removed on the")
print("      page report, the mark was on screen, no colour seam")
