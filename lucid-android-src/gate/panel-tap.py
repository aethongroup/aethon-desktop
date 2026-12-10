#!/usr/bin/env python3
"""Find a control on the panel by its own label and print the centre of its bounds.

The panel is native Android, so uiautomator can see it - unlike the WebView, whose tree this app
deliberately leaves empty. A tap is computed from the element's own rect, never from a percentage of
the screen: a percentage tap is what put a previous gate's text into the launcher's search box.
"""
import re
import sys
import xml.etree.ElementTree as ET


def main():
    if len(sys.argv) < 3:
        print("usage: panel-tap.py <dump.xml> <label>", file=sys.stderr)
        return 2
    path, label = sys.argv[1], sys.argv[2]
    want = label.strip().lower()
    try:
        tree = ET.parse(path)
    except Exception as e:
        print("FAIL: the UI dump could not be parsed (%s), so no control was found" % e, file=sys.stderr)
        return 3
    # A control is a node with its own label. The panel also carries prose, and prose is not a control:
    # the LUCID panel's first screen says "a stop that works from anywhere", so a substring search found
    # that sentence and tapped it when the gate asked for "Stop" - run 48359239580, 9 December, pressed a
    # paragraph and then failed the build for not reporting a task as stopped. So the substring pass only
    # considers nodes the panel itself marks clickable; an exact label still matches anywhere, because a
    # control's label often sits on a child view that is not the clickable one.
    best = None
    loose = None
    for node in tree.iter("node"):
        text = (node.get("text") or "").strip().lower()
        desc = (node.get("content-desc") or "").strip().lower()
        if text == want or desc == want:
            best = node
            break
        if loose is None and (node.get("clickable") == "true") and (want in text or want in desc):
            loose = node
    if best is None:
        best = loose
    if best is None:
        print("FAIL: no control on the panel says %r, so the step that needs it cannot run" % label,
              file=sys.stderr)
        return 4
    bounds = best.get("bounds") or ""
    m = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", bounds)
    if not m:
        print("FAIL: the control %r has no usable bounds (%r)" % (label, bounds), file=sys.stderr)
        return 5
    x1, y1, x2, y2 = (int(v) for v in m.groups())
    if x2 <= x1 or y2 <= y1:
        print("FAIL: the control %r has an empty rect %s" % (label, bounds), file=sys.stderr)
        return 6
    # Every tap says what it landed on, in the tap's own log line: a row that presses something and
    # then reports a fact about the app has to show the rect it pressed, or a tap that hit a different
    # control reads as a verdict on the product (run 48359239580 pressed 540 1665 - inside the Start
    # button - while claiming to press Stop).
    print("rect=%s label=%r clickable=%s" % (bounds, (best.get("text") or best.get("content-desc") or "").strip(), best.get("clickable")),
          file=sys.stderr)
    print("%d %d" % ((x1 + x2) // 2, (y1 + y2) // 2))
    return 0


def selftest():
    """The guard is only a guard if it has been seen to refuse the thing that fooled it."""
    import tempfile
    import os

    def dump(body):
        f = tempfile.NamedTemporaryFile("w", suffix=".xml", delete=False)
        f.write('<?xml version="1.0" encoding="UTF-8"?><hierarchy>%s</hierarchy>' % body)
        f.close()
        return f.name

    para = ('<node text="LUCID opens another app&#39;s screen, reads it, and presses what the task needs. '
            'One task at a time, every step shown before it runs, and a stop that works from anywhere." '
            'clickable="false" bounds="[42,211][1038,397]"/>')
    button = '<node text="Stop" clickable="true" bounds="[100,200][300,260]"/>'
    cases = [
        ("a paragraph that mentions stop is not a control", dump(para), 4),
        ("a clickable Stop is the control", dump(para + button), 0),
        ("prose alone never matches", dump('<node text="tap stop when you are done" clickable="false" bounds="[0,0][10,10]"/>'), 4),
        ("an empty rect is refused", dump('<node text="Stop" clickable="true" bounds="[5,5][5,5]"/>'), 6),
    ]
    failed = 0
    for name, path, want_rc in cases:
        sys.argv = ["panel-tap.py", path, "Stop"]
        try:
            rc = main()
        except SystemExit as e:
            rc = e.code
        ok = rc == want_rc
        if not ok:
            failed += 1
        print(("ok    " if ok else "FAIL  ") + "%s -> exit %s (wanted %s)" % (name, rc, want_rc))
        os.unlink(path)
    print("selftest passed: a paragraph is never a control" if not failed else "selftest FAILED: %d case(s)" % failed)
    return 1 if failed else 0


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--selftest":
        sys.exit(selftest())
    sys.exit(main())
