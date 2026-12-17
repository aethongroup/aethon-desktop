#!/usr/bin/env python3
"""Proves look-check.py: a matching look passes, a drifted token fails by name, an unknown token fails.

The point of the checker is to catch the release that ships the old defaults after the look was photographed
from a token file, so the case that matters most is the drifted one.
"""
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(os.path.dirname(HERE), "tools", "look-check.py")
FAILS = 0


def check(name, ok, detail=""):
    global FAILS
    if ok:
        print("PASS %s" % name)
    else:
        print("FAIL %s%s" % (name, (" - " + detail) if detail else ""))
        FAILS += 1


THEME = '''package com.aethon.stash;
public final class Theme {
    public static int accent() { return tok("accent", Style.ACCENT); }
    public static int text() { return tok("text", 0xFFF1F7F4, 0xFF0F1113); }
    public static int bgTop() { return tok("bgTop", 0xFF0B1622, 0xFFF8FBFF); }
}
'''
STYLE = '''package com.aethon.stash;
public final class Style {
    public static final int ACCENT = 0xFF2563EB;
    public static final int INK = 0xFFFFFFFF;
}
'''


def run(theme, style, tokens):
    with tempfile.TemporaryDirectory() as tmp:
        tp = os.path.join(tmp, "Theme.java"); open(tp, "w").write(theme)
        sp = os.path.join(tmp, "Style.java"); open(sp, "w").write(style)
        kp = os.path.join(tmp, "look.json"); open(kp, "w").write(tokens)
        p = subprocess.run([sys.executable, TOOL, "--theme", tp, "--style", sp, "--tokens", kp],
                           capture_output=True, text=True)
        return p.returncode, p.stdout + p.stderr


def main():
    good = '{"name":"direction-3-glass","accent":"#FF2563EB","text":"#FFF1F7F4","text_light":"#FF0F1113","bgTop":"#FF0B1622","bgTop_light":"#FFF8FBFF"}'
    code, out = run(THEME, STYLE, good)
    check("a look that matches the shipped defaults passes", code == 0, out.strip())

    drifted = good.replace('"#FFF8FBFF"', '"#FFFFFFFF"')
    code, out = run(THEME, STYLE, drifted)
    check("a token that drifted from the shipped default fails", code == 1 and "bgTop_light" in out, out.strip())

    unknown = '{"name":"x","accentDim":"#332563EB"}'
    code, out = run(THEME, STYLE, unknown)
    check("a token the release cannot carry fails by name", code == 1 and "accentDim" in out, out.strip())

    empty = '{"name":"nothing"}'
    code, out = run(THEME, STYLE, empty)
    check("a look with no colour in it is not a pass", code == 2, out.strip())

    print("SELFTEST RESULT %d case(s) failed" % FAILS)
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
