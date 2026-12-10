#!/usr/bin/env python3
"""Assert the wrapper's own safe-area line.

The Android wrapper logs exactly one line from SentrixInsets:

  insets status=<bool> nav=<bool> ime=<n> navBottom=<n> gesture=<n> cutoutTop=<n> cutoutLeft=<n> cutoutRight=<n> padBottom=<n>

This checks the line exists, carries every field, and that the bottom padding the app applied is the
largest of the keyboard, the navigation bar and the gesture area - the rule the app is meant to
follow. Exit 0 pass, 1 fail, 2 NOT MEASURED (no line at all).

Optional second argument: the display density in dpi, used only to print the insets in dp.
"""
import re
import sys

FIELDS = ["status", "nav", "ime", "navBottom", "gesture", "cutoutTop", "cutoutLeft", "cutoutRight", "padBottom"]


# --self-test: the rule is only a rule if it still catches the fault it was written for. Each case is
# a safe-area line and what the check must say about it. Nur and Al-Mahdy shipped the third case -
# they logged the status bar's 63 px and padded the page by the cutout's 0 - so that line is here in
# its own right, not as a hypothetical.
SELFTESTS = [
    ("insets status=true nav=true ime=0 navBottom=126 gesture=0 cutoutTop=0 cutoutLeft=0 "
     "cutoutRight=0 statusTop=63 padTop=63 padBottom=126", 0, "INSETS PASS"),
    ("insets status=true nav=true ime=0 navBottom=126 gesture=0 cutoutTop=100 cutoutLeft=0 "
     "cutoutRight=0 statusTop=63 padTop=100 padBottom=126", 0, "INSETS PASS"),
    ("insets status=true nav=true ime=0 navBottom=126 gesture=0 cutoutTop=0 cutoutLeft=0 "
     "cutoutRight=0 statusTop=63 padTop=0 padBottom=126", 1,
     "padTop is 0 but the larger of the status bar (63) and the cutout (0) is 63"),
    ("insets status=true nav=true ime=0 navBottom=126 gesture=0 cutoutTop=100 cutoutLeft=0 "
     "cutoutRight=0 statusTop=63 padTop=63 padBottom=126", 1,
     "padTop is 63 but the larger of the status bar (63) and the cutout (100) is 100"),
    # the shape every wrapper printed before today: no padTop, so the top is unmeasured, not passed
    ("insets status=true nav=true ime=0 navBottom=126 gesture=0 cutoutTop=0 cutoutLeft=0 "
     "cutoutRight=0 padBottom=126", 0, "top not measured"),
    # a bottom that is not the largest of the three: the rule the file was written for
    ("insets status=true nav=true ime=0 navBottom=126 gesture=0 cutoutTop=0 cutoutLeft=0 "
     "cutoutRight=0 statusTop=63 padTop=63 padBottom=0", 1,
     "padBottom is 0 but the largest of ime/navBottom/gesture is 126"),
]


def selftest():
    import io, contextlib, tempfile, os
    bad = 0
    for i, (line, want_rc, want_text) in enumerate(SELFTESTS, 1):
        fd, path = tempfile.mkstemp(suffix=".txt")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write("I/Aethon: " + line + "\n")
            buf = io.StringIO()
            argv = sys.argv
            sys.argv = ["android_insets_assert.py", path]
            try:
                with contextlib.redirect_stdout(buf):
                    rc = main()
            finally:
                sys.argv = argv
            out = buf.getvalue()
            if rc != want_rc or want_text not in out:
                bad += 1
                print("SELF-TEST FAIL case " + str(i) + ": want exit " + str(want_rc) + " and \""
                      + want_text + "\", got exit " + str(rc) + ": " + out.strip().replace("\n", " | "))
        finally:
            try:
                os.unlink(path)
            except OSError:
                pass
    if bad:
        print("SELF-TEST FAILED: " + str(bad) + " of " + str(len(SELFTESTS)) + " cases did not behave")
        return 1
    print("SELF-TEST PASS: " + str(len(SELFTESTS)) + " safe-area lines read as they must, including the "
          "statusTop=63 padTop=0 line Nur and Al-Mahdy shipped")
    return 0


def main():
    if len(sys.argv) < 2:
        print("usage: android_insets_assert.py <insets log> [density_dpi]")
        return 2
    raw = open(sys.argv[1], encoding="utf-8", errors="replace").read()
    lines = [ln for ln in raw.splitlines() if "insets status=" in ln]
    if not lines:
        print("NOT MEASURED: the app never logged a safe-area line, so the insets were not measured at all")
        return 2
    if len(lines) > 1:
        print("FAIL: the app logged " + str(len(lines)) + " safe-area lines; the gate needs exactly one")
        return 1
    line = lines[0][lines[0].index("insets status="):].strip()
    print("line " + line)
    vals = {}
    for f in FIELDS:
        m = re.search(r"\b" + f + r"=(\S+)", line)
        if not m:
            print("FAIL: the safe-area line has no " + f + " field")
            return 1
        vals[f] = m.group(1)
    try:
        ime, navb, gest, pad = int(vals["ime"]), int(vals["navBottom"]), int(vals["gesture"]), int(vals["padBottom"])
        cut = int(vals["cutoutTop"])
    except ValueError:
        print("FAIL: the safe-area line does not carry numbers where it must: " + line)
        return 1
    want = max(ime, navb, gest)
    if pad != want:
        print("FAIL: padBottom is " + str(pad) + " but the largest of ime/navBottom/gesture is " + str(want))
        return 1
    if cut < 0 or ime < 0 or navb < 0 or gest < 0:
        print("FAIL: a negative inset appeared: " + line)
        return 1
    # The top, when the wrapper says what it applied. A line that carries padTop is claiming the
    # page clears the top edge, and the only honest claim is the larger of the status bar and the
    # cutout: Nur and Al-Mahdy logged statusTop=63 and then padded by cutoutTop=0 on a phone without
    # a notch, and the log agreed with itself. A wrapper that does not log padTop is not failed here -
    # it is reported as unmeasured at the top, because the check cannot invent the number.
    m_padt = re.search(r"\bpadTop=(\S+)", line)
    m_st = re.search(r"\bstatusTop=(\S+)", line)
    if m_padt:
        if not m_st:
            print("FAIL: the line carries padTop but no statusTop, so the top it applied cannot be checked: " + line)
            return 1
        try:
            padt, st = int(m_padt.group(1)), int(m_st.group(1))
        except ValueError:
            print("FAIL: padTop or statusTop is not a number: " + line)
            return 1
        want_top = max(st, cut)
        if padt != want_top:
            print("FAIL: padTop is " + str(padt) + " but the larger of the status bar (" + str(st)
                  + ") and the cutout (" + str(cut) + ") is " + str(want_top))
            return 1
    else:
        print("top not measured: the safe-area line carries no padTop, so this row cannot say whether the page clears the status bar")
    if len(sys.argv) > 2:
        try:
            dpi = float(sys.argv[2])
            if dpi > 0:
                k = 160.0 / dpi
                print("dp top=" + str(round(cut * k, 2)) + " bottom=" + str(round(pad * k, 2)) + " (density " + str(int(dpi)) + " dpi)")
        except ValueError:
            pass
    print("INSETS PASS: padBottom=" + str(pad) + " is the largest of ime=" + str(ime) + " navBottom=" + str(navb) + " gesture=" + str(gest) + ", cutoutTop=" + str(cut))
    return 0


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--self-test":
        sys.exit(selftest())
    sys.exit(main())
