#!/usr/bin/env python3
"""Tap a control the page itself says is there.

    python3 tools/android/page-map.py --tap "الاسم" [--timeout 12]
    python3 tools/android/page-map.py --list

Why this exists beside tap-text.py: tap-text reads uiautomator's dump, and uiautomator connects, reads once and
leaves. Chromium needs two to three seconds to serialise this page, so a one-shot dump reads a tree that has not
arrived - measured 2027-01-02, run 53214984933, where the dumps taken by the harness's own screen print carried
the whole page at 23:20:19 and 23:22:33 and every dump taken for a tap in between carried one string. A screen
reader is a client that stays connected, so the page's tree is fine for people; a harness is not, so the harness
gets a measurement instead of a guess.

The app asks the page every two seconds for its own visible controls and their centres in physical pixels, and
writes them to logcat with the WebView's origin on the screen:

    I AlHayatMap: origin=0,0 map="{\"w\":720,\"h\":1280,\"dpr\":2,\"c\":[[\"ادخل\",360,1020],...]}"

A tap taken from that is the page's own layout at that moment. A coordinate that is not in the map is not
tapped: exit 3 says the harness could not find its target, never that the app is wrong.
"""
import json
import subprocess
import sys

TAG = "AlHayatMap"


def lines():
    out = subprocess.run(["adb", "logcat", "-d", "-s", TAG + ":I"],
                         capture_output=True, text=True).stdout
    return out.splitlines()


def parse_line(line):
    """(origin, map) for a line the app wrote, or None.

    The map is the result of evaluateJavascript, so logcat carries it as a JSON string literal - it is decoded
    once to get the text and once more to get the object. A line that does not decode is skipped rather than
    guessed at."""
    i = line.find("origin=")
    j = line.find(" map=", i + 1)
    if i < 0 or j < 0:
        return None
    try:
        ox, oy = (int(v) for v in line[i + 7:j].strip().split(","))
    except Exception:
        return None
    raw = line[j + 5:].strip()
    try:
        data = json.loads(json.loads(raw))
    except Exception:
        return None
    if not isinstance(data, dict) or "c" not in data:
        return None
    return (ox, oy), data


def parse(lines_):
    out = []
    for line in lines_:
        got = parse_line(line)
        if got:
            out.append(got)
    return out


def find_control(data, needle):
    """The centre of the first control whose label matches, in screen pixels, or None.

    An exact label first, then a substring: "PIN" is a field's own name and also part of "ادخل باسمك والـ PIN"."""
    controls = data.get("c") or []
    for exact in (True, False):
        for item in controls:
            try:
                label, x, y = item[0], int(item[1]), int(item[2])
            except Exception:
                continue
            if (label == needle) if exact else (needle in label):
                return (label, x, y)
    return None


def head_crosses(data):
    """(verdict, text) for the header the screen draws: does the name reach the hairline that ends the header?

    Measured on the device rather than on a render, because the render does not carry the phone's font: on the
    installed 1.5.358 the progress screen's header was clean and the subject page's hairline still ran through
    بوربوينت, and no render at the phone's size showed that. The map carries the two boxes; this reads them."""
    g = data.get("g") or {}
    try:
        hdb, h1b = int(g["hdB"]), int(g["h1B"])
    except Exception:
        return None, "COULD-NOT-RUN: the map carries no header geometry, so whether the hairline crosses the name was not measured"
    if h1b > hdb - 2:
        return False, ("FAIL: the name \"%s\" runs to %d and the header ends at %d - the hairline is drawn through the "
                       "name" % (g.get("h1Name", "?"), h1b, hdb))
    return True, ("PASS: the name \"%s\" ends at %d, inside a header that ends at %d"
                  % (g.get("h1Name", "?"), h1b, hdb))


def labels_of(data):
    return [str(item[0]) for item in (data.get("c") or []) if item]


def tap(needle, timeout):
    """Wait for a map the app wrote after this call, then tap the control from it."""
    seen = len(parse(lines()))
    deadline = __import__("time").time() + timeout
    last = None
    while __import__("time").time() < deadline:
        got = parse(lines())
        if len(got) > seen:
            seen = len(got)
            origin, data = got[-1]
            last = data
            hit = find_control(data, needle)
            if hit:
                label, x, y = hit
                sx, sy = origin[0] + x, origin[1] + y
                print("tap '%s' at %d,%d (the page's own map: %sx%s dpr=%s, webview at %d,%d)"
                      % (label, sx, sy, data.get("w"), data.get("h"), data.get("dpr"), origin[0], origin[1]))
                subprocess.run(["adb", "shell", "input", "tap", str(sx), str(sy)], check=False)
                return 0
        __import__("time").sleep(1)
    carried = "|".join(labels_of(last)) if last else "no map at all"
    print("COULD-NOT-RUN: '%s' is not in the page's own map after %ds; the last map carried: %s - so nothing was "
          "tapped and nothing here is a verdict about the app" % (needle, timeout, carried))
    return 3


# ---- THE PLANTED CASES ------------------------------------------------------------------------------------
# A gate whose failing side has never been seen to fail is a plan. These need no device: they drive the same
# parser and the same finder the tap uses, and one case in each family must come back empty.
LINE = ('01-02 01:47:00.123  3152  3152 I AlHayatMap: origin=0,0 map='
        '"{\\"w\\":720,\\"h\\":1280,\\"dpr\\":2,\\"c\\":[[\\"الاسم\\",360,560],[\\"PIN\\",360,700],'
        '[\\"ادخل باسمك والـ PIN\\",360,300]]}"')
NOISY = "01-02 01:47:00.123  3152  3152 I AlHayatMap: map=not json at all"
BADVAL = '01-02 01:47:00.123  3152  3152 I AlHayatMap: origin=0,0 map="{\\"err\\":\\"boom\\"}"'


def selftest():
    cases = []

    def case(name, got, want):
        cases.append((name, got, want))

    got = parse([LINE])
    case("a line the app wrote is read", len(got), 1)
    case("its origin is read", got[0][0] if got else None, (0, 0))
    case("its controls are read", len(got[0][1]["c"]) if got else 0, 3)
    case("a line that is not json is skipped", len(parse([NOISY])), 0)
    case("a map with no controls is not a hit", find_control({"c": []}, "الاسم"), None)
    case("an exact label is found at its own centre", (find_control(got[0][1], "الاسم") or (None, None, None))[1:], (360, 560))
    case("a label that is not there is not found", find_control(got[0][1], "مش موجود"), None)
    case("an exact name beats a longer label containing it",
         (find_control(got[0][1], "PIN") or (None,))[0], "PIN")
    case("a map with an error and no controls yields none", labels_of(parse_line(BADVAL)[1] if parse_line(BADVAL) else {}), [])
    case("the labels a map carried can be printed", labels_of(got[0][1])[:1], ["الاسم"])
    # THE HAIRLINE, ON THE DEVICE'S OWN NUMBERS. Both directions, because "the name is clear" and "the name is cut"
    # look the same to a check that only prints.
    case("a name that ends inside its header is clear",
         head_crosses({"g": {"hdB": 140, "h1B": 126, "h1Name": "x"}})[0], True)
    case("a name that reaches the header's edge is cut",
         head_crosses({"g": {"hdB": 128, "h1B": 137, "h1Name": "x"}})[0], False)
    case("a map with no header geometry is not a pass",
         head_crosses({"g": {}})[0], None)

    bad = 0
    for name, got_, want in cases:
        if got_ != want:
            bad += 1
            print("FAIL selftest: %s -> wanted %r, got %r" % (name, want, got_))
        else:
            print("ok   selftest: %s" % name)
    print("CASES RUN: %d" % len(cases))
    if bad:
        print("FAIL: page-map self-test: %d of %d cases did not behave" % (bad, len(cases)))
        return 1
    print("PASS: page-map self-test")
    return 0


def main():
    argv = sys.argv[1:]
    if "--selftest" in argv:
        return selftest()
    timeout = 12
    if "--timeout" in argv:
        timeout = int(argv[argv.index("--timeout") + 1])
    if "--list" in argv:
        got = parse(lines())
        if not got:
            print("COULD-NOT-RUN: the app has written no map - is the app in front and is this build one that "
                  "writes AlHayatMap?")
            return 3
        origin, data = got[-1]
        print("page %sx%s dpr=%s, webview at %d,%d: %s"
              % (data.get("w"), data.get("h"), data.get("dpr"), origin[0], origin[1], "|".join(labels_of(data))))
        return 0
    if "--check-head" in argv:
        got = parse(lines())
        if not got:
            print("COULD-NOT-RUN: the app has written no map, so the header was not measured")
            return 3
        ok, why = head_crosses(got[-1][1])
        print(why)
        return 0 if ok else (3 if ok is None else 1)
    if "--tap" in argv:
        return tap(argv[argv.index("--tap") + 1], timeout)
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
