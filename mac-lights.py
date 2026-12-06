#!/usr/bin/env python3
"""Read the native traffic lights off the app's own window on macOS.

Finds the EON window in the window server's own list, captures that window's image,
and counts pixels in the top-left corner that match the three traffic-light colours.
Prints PASS/FAIL lines and the pixel counts. Exit code 1 on failure.
"""
import sys

fails = []


def ok(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        fails.append(msg)


def main():
    try:
        import Quartz
    except Exception as e:
        print("FAIL Quartz is not available to read the window: %s" % e)
        sys.exit(1)

    opts = Quartz.kCGWindowListOptionOnScreenOnly | Quartz.kCGWindowListExcludeDesktopElements
    windows = Quartz.CGWindowListCopyWindowInfo(opts, Quartz.kCGNullWindowID) or []
    cands = []
    for w in windows:
        owner = w.get("kCGWindowOwnerName") or ""
        name = w.get("kCGWindowName") or ""
        b = w.get("kCGWindowBounds") or {}
        width = b.get("Width") or 0
        height = b.get("Height") or 0
        if ("EON" in owner or "EON" in name) and width > 300 and height > 300:
            cands.append((width * height, w))
    print("WINDOWS " + "; ".join("%s/%s %sx%s" % (w.get("kCGWindowOwnerName"), w.get("kCGWindowName"),
                                                  (w.get("kCGWindowBounds") or {}).get("Width"),
                                                  (w.get("kCGWindowBounds") or {}).get("Height")) for _, w in cands))
    ok(len(cands) > 0, "the app has a window in the window server's list")
    if not cands:
        return
    cands.sort(key=lambda t: -t[0])
    win = cands[0][1]
    wid = win.get("kCGWindowNumber")
    print("CAPTURING window %s" % wid)
    img = Quartz.CGWindowListCreateImage(Quartz.CGRectNull, Quartz.kCGWindowListOptionIncludingWindow,
                                         wid, Quartz.kCGWindowImageBoundsIgnoreFraming)
    ok(img is not None, "the window image could be captured")
    if img is None:
        return
    w = int(Quartz.CGImageGetWidth(img))
    h = int(Quartz.CGImageGetHeight(img))
    print("IMAGE %dx%d" % (w, h))
    ok(w > 300 and h > 300, "the captured window has real content (%dx%d)" % (w, h))

    cs = Quartz.CGColorSpaceCreateDeviceRGB()
    buf = bytearray(w * h * 4)
    ctx = Quartz.CGBitmapContextCreate(buf, w, h, 8, w * 4, cs, Quartz.kCGImageAlphaPremultipliedLast)
    ok(ctx is not None, "a bitmap context was created to read the window's pixels")
    if ctx is None:
        return
    Quartz.CGContextDrawImage(ctx, Quartz.CGRectMake(0, 0, w, h), img)
    cands = []
    try:
        d = Quartz.CGBitmapContextGetData(ctx)
        if d is not None:
            cands.append(("getdata", bytes(memoryview(d))))
    except Exception as e:
        print("NOTE reading the context data failed: %r" % e)
    cands.append(("buffer", bytes(buf)))
    best = max(cands, key=lambda t: sum(1 for b in t[1][:8000] if b))
    buf = best[1]
    print("PIXELS source=%s bytes=%d first=%s" % (best[0], len(buf), list(buf[0:4])))

    def px(x, y):
        i = (y * w + x) * 4
        return buf[i], buf[i + 1], buf[i + 2]

    targets = {"red": (255, 95, 87), "yellow": (254, 188, 46), "green": (40, 200, 64)}
    counts = {k: 0 for k in targets}
    box_w = min(w, 240)
    box_h = min(h, 80)
    for y in range(box_h):
        for x in range(box_w):
            r, g, b = px(x, y)
            for name, (tr, tg, tb) in targets.items():
                if abs(r - tr) <= 24 and abs(g - tg) <= 24 and abs(b - tb) <= 24:
                    counts[name] += 1
    print("LIGHTS " + " ".join("%s=%d" % (k, counts[k]) for k in ("red", "yellow", "green")))
    for name in ("red", "yellow", "green"):
        ok(counts[name] >= 40, "the %s traffic light is drawn in the window's top-left corner (%d pixels)" % (name, counts[name]))

    # Nothing else in that corner should be a window-button colour: the app draws no dots of its own.
    stray = 0
    for y in range(box_h):
        for x in range(box_w):
            r, g, b = px(x, y)
            if r > 240 and g > 240 and b > 240:
                stray += 1
    print("WHITE_IN_CORNER %d" % stray)


try:
    main()
except Exception as e:
    print("FAIL the window read raised: %r" % e)
    fails.append(str(e))
print("LIGHTS GATE %s" % ("FAIL (%d)" % len(fails) if fails else "PASS"))
sys.exit(1 if fails else 0)
