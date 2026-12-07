#!/usr/bin/env python3
"""Read the opening-screen record taken with every animation frame callback dead.

The record is window.__sentrixOpen, written by assets/sentrix-open.js. On a real device the WebView
stops producing frames during the launch hand-off, so a hide that waits for a frame never runs and
the mark sits until the 8000 ms backstop. This asserts the frame-free path: the record exists, the
backstop did not fire, frames were actually dead (or the run proved nothing), and the hide happened
inside the 2500 ms ceiling.

Exit 0 pass, 1 fail, 2 NOT MEASURED (no record to read at all).
"""
import json
import re
import sys


def main():
    if len(sys.argv) < 2:
        print("usage: android_raf_assert.py <record file>")
        return 2
    raw = open(sys.argv[1], encoding="utf-8", errors="replace").read().strip()
    m = re.search(r"\{.*\}", raw, re.S)
    if not m:
        print("NOT MEASURED: no opening-screen record was written with frames dead, so nothing was measured: " + raw[:200])
        return 2
    try:
        r = json.loads(m.group(0))
    except Exception as e:
        print("NOT MEASURED: the record could not be read (" + str(e) + "): " + raw[:200])
        return 2
    print("record " + json.dumps(r))
    if r.get("backstop"):
        print("FAIL: the backstop hid the opening screen, so the frame-free path never ran")
        return 1
    if r.get("frames", 0) != 0:
        print("FAIL: frames were not actually dead (frames=" + str(r.get("frames")) + "), so this run proved nothing")
        return 1
    for k in ("startAt", "hiddenAt"):
        if not isinstance(r.get(k), (int, float)):
            print("NOT MEASURED: the record has no " + k + ", so the timing cannot be checked: " + json.dumps(r))
            return 2
    span = r["hiddenAt"] - r["startAt"]
    if span > 2500:
        print("FAIL: with every frame callback dead the opening screen held " + str(span) + " ms, past the 2500 ms ceiling")
        return 1
    print("FRAME-FREE PASS: hidden " + str(span) + " ms after it started, frames=0, no backstop")
    return 0


if __name__ == "__main__":
    sys.exit(main())
