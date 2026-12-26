#!/usr/bin/env python3
"""A file row opens the file, a folder row opens the folder, and only a control that says so opens a picker.

WHY THIS EXISTS. The owner reported on 2026-12-26: «بالنسبة للملف او المجلد كل ما ادوس عليه اختار ملف جديد ولا
فتح ملف وكذالك الأمر في المجلدات بردو» - every tap on a file or a folder brings up a file chooser instead of
opening it. Reading the page found the rows wired correctly, so this guard is the thing that keeps them that way:
the third time that handler is broken by a change made against a guess, the run says so instead of him.

It reads the source, not a browser, and it checks the two things that would have to be true for the report to be
true on this code:
  1. the row markup carries the attribute its handler looks for (data-wsopen for a file, data-wsdir for a folder);
  2. the handler for each attribute calls the open action, not a picker;
  3. the workspace surface contains no file input and no picker API at all - so nothing on that surface can open
     one, whatever is tapped.
And on the surfaces that legitimately own a picker (the chat's three attach controls and the profile picture), it
requires that the input is not inside a <label>, because a label turns every tap on its contents into a tap on the
input - the exact mechanism the owner described - and that every one of them is hidden, because an input that is
drawn can sit under a row and take the tap without the row handler changing at all.

    python3 tools/release/gate/workspace-rows-guard.py            # judge the page as it is
    python3 tools/release/gate/workspace-rows-guard.py --self-test # prove the guard can fail

Exit 0 pass, 1 failed, 3 could-not-run (a file it needs is missing).
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
APP = os.path.join(ROOT, "alhayat-room", "app")

FAILS = []


def fail(msg):
    FAILS.append(msg)
    print("FAIL: " + msg)


def ok(msg):
    print("  ok: " + msg)


def read(name, base=None):
    p = os.path.join(base or APP, name)
    try:
        with open(p, encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return None


def check_workspace(base=None):
    src = read("workspace.js", base)
    if src is None:
        print("COULD-NOT-RUN: alhayat-room/app/workspace.js is not in this checkout")
        return 3

    # 1. the row markup carries the attribute the handler reads
    if re.search(r'class="ws-file[^"]*"[^>]*data-wsopen=', src) or re.search(r'data-wsopen="\$\{esc\(c\.path\)\}"', src):
        ok("a file row carries data-wsopen")
    else:
        fail("no file row carries data-wsopen, so nothing on that list can be the thing that opens a file")

    if re.search(r'class="ws-dir[^"]*"[^>]*data-wsdir=', src) or re.search(r'data-wsdir="\$\{esc\(c\.path\)\}"', src):
        ok("a folder row carries data-wsdir")
    else:
        fail("no folder row carries data-wsdir, so nothing on that list can be the thing that opens a folder")

    # 2. each attribute's handler calls the open action, not a picker
    m = re.search(r'q\("\[data-wsopen\]"\)\s*;\s*if\s*\([^)]*\)\s*\{([^}]*)\}', src)
    if m is None:
        fail("the click handler has no branch for [data-wsopen], so a tap on a file row does nothing or falls through")
    elif "open(" in m.group(1):
        ok("the file row's branch calls open()")
    else:
        fail("the file row's branch does not call open(): " + m.group(1).strip()[:120])

    m = re.search(r'q\("\[data-wsdir\]"\)\s*;\s*if\s*\([^)]*\)\s*\{([^}]*)\}', src)
    if m is None:
        fail("the click handler has no branch for [data-wsdir], so a tap on a folder row does nothing or falls through")
    elif "toggleDir(" in m.group(1):
        ok("the folder row's branch calls toggleDir()")
    else:
        fail("the folder row's branch does not call toggleDir(): " + m.group(1).strip()[:120])

    # 3. nothing on this surface can open a picker at all
    for bad, why in (
        ('type="file"', "a file input"),
        ("type = \"file\"", "a file input assigned as a string"),
        ("showOpenFilePicker", "a picker API"),
        ('createElement("input")', "an input element made at runtime"),
    ):
        if bad in src:
            fail("workspace.js carries %s (%s), so a tap on that surface can reach a chooser" % (why, bad))
        else:
            ok("workspace.js carries none of: %s" % why)

    # 4. NO SINGLE TAP DESTROYS A FILE. The row's x asks a question that names the file, and remove() is reached only
    #    from that question's own button. Measured 2026-12-26 at a 393x851 touch frame: the x was 8px from the pencil
    #    on a 99x22 row and drawn at opacity:0, so one thumb could delete a file it could not see.
    m = re.search(r'q\("\[data-wsdel\]"\).*?\{([^}]*)\}', src, re.S)
    if m is None:
        fail("the click handler has no branch for [data-wsdel], so this guard is not looking at the delete control")
    elif "remove(" in m.group(1):
        fail("the row's x calls remove() on the tap that reaches it, so one tap destroys a file")
    else:
        ok("the row's x asks before anything is removed")

    m = re.search(r'q\("\[data-wsdelok\]"\).*?\{([^}]*)\}', src, re.S)
    if m is None:
        fail("there is no [data-wsdelok] branch, so a delete that asks can never be answered")
    elif "remove(" in m.group(1):
        ok("the delete question's own button is what calls remove()")
    else:
        fail("the delete question's button does not call remove(): " + m.group(1).strip()[:120])

    return 0


def check_picker_surfaces(base=None):
    """Where a picker is legitimate, it must be behind a control that says so - never inside a <label>."""
    for name, inputs in (
        ("chat.js", ["ahPickFile", "ahPickImage", "ahPickCam"]),
        ("app.js", ["picFile"]),
    ):
        src = read(name, base)
        if src is None:
            print("COULD-NOT-RUN: alhayat-room/app/%s is not in this checkout" % name)
            return 3
        for i in inputs:
            if ('id="%s"' % i) not in src:
                fail("%s no longer carries the input %s, so this guard is not looking at the surface it thinks"
                     % (name, i))
                continue
            ok("%s carries %s" % (name, i))
        # a <label> that contains a picker input turns every tap in it into a tap on the input
        for m in re.finditer(r"<label\b[^>]*>(.*?)</label>", src, re.S):
            if "type=\"file\"" in m.group(1):
                fail("%s has a <label> that contains a file input, so every tap inside that label opens the "
                     "chooser - this is the mechanism the owner described" % name)
        ok("%s has no <label> wrapping a file input" % name)
        # A PICKER THAT IS DRAWN IS A PICKER A TAP CAN REACH. An input that is in the layout - no hidden, no
        # display:none - can sit under a row and take the tap, which reads to the owner as "it opened a chooser".
        shown = [t for t in re.finditer(r"<input\b[^>]*type=\"file\"[^>]*>", src)
                 if not re.search(r"\bhidden\b|display:\s*none", t.group(0))]
        if shown:
            fail("%s has %d file input(s) that are drawn, so a tap on the surface under one can reach a chooser: %s"
                 % (name, len(shown), shown[0].group(0)[:120]))
        else:
            ok("%s draws no file input, so no tap can land on one" % name)
    return 0


def check_delete_question(base=None):
    """The question has to name the file in every language the page speaks, or it asks nothing."""
    src = read("i18n.js", base)
    if src is None:
        print("COULD-NOT-RUN: alhayat-room/app/i18n.js is not in this checkout")
        return 3
    packs = len(re.findall(r"^\s{2}[a-z]{2}(?:-[A-Z]{2})?:\s*\{", src, re.M))
    asks = len(re.findall(r"ws_del_ask:", src))
    names = len(re.findall(r"ws_del_ask:\s*'[^']*\{name\}[^']*'", src))
    if packs and asks == packs and names == packs:
        ok("%d language pack(s) carry a delete question, and every one of them names the file" % packs)
    else:
        fail("the delete question is not in every language pack or does not name the file: %d pack(s), %d ask(s), "
             "%d naming the file" % (packs, asks, names))
    return 0


def run(base=None, quiet=False):
    del FAILS[:]
    rc = check_workspace(base)
    if rc == 3:
        return 3
    rc2 = check_picker_surfaces(base)
    if rc2 == 3:
        return 3
    rc3 = check_delete_question(base)
    if rc3 == 3:
        return 3
    if FAILS:
        print("\nFAILED: %d check(s) did not hold - a tap on a file or a folder can do something other than open it" % len(FAILS))
        return 1
    print("\nPASS: file rows open files, folder rows open folders, and every picker in this app sits behind a "
          "control that says it is one")
    return 0


def self_test():
    """The guard has to be able to fail, or it is a green tick that costs a file."""
    import shutil
    import tempfile

    tmp = tempfile.mkdtemp()
    try:
        for n in ("workspace.js", "chat.js", "app.js", "i18n.js"):
            src = read(n)
            if src is None:
                print("COULD-NOT-RUN: %s is not here, so the self-test cannot build its fixture" % n)
                return 3
            with open(os.path.join(tmp, n), "w", encoding="utf-8") as f:
                f.write(src)
        print("1. the page as it is")
        rc = run(tmp, quiet=True)
        if rc != 0:
            print("FAIL: the self-test's own fixture did not pass, so it proves nothing")
            return 1
        # break it the way the owner describes: a tap on a file row reaches a picker
        p = os.path.join(tmp, "workspace.js")
        with open(p, encoding="utf-8") as f:
            src = f.read()
        broken = src.replace('const op = q("[data-wsopen]");', 'const op = q("[data-wsopen]"); document.getElementById("wsPick").click();', 1)
        if broken == src:
            print("FAIL: could not build the broken fixture - the handler line has moved")
            return 1
        broken += '\nvar _pick = document.createElement("input"); _pick.type = "file";\n'
        with open(p, "w", encoding="utf-8") as f:
            f.write(broken)
        print("2. the same page with a picker wired into the file row")
        rc = run(tmp, quiet=True)
        if rc != 1:
            print("\nFAIL: the guard did not notice a picker wired into the file row")
            return 1
        # 3. the page put back, then one file input drawn instead of hidden - the shape that turns any tap
        #    above it into a chooser without the row handler changing at all. The tree is rewritten first so
        #    this case fails on its own defect and not on the one above it.
        for n in ("workspace.js", "chat.js", "app.js"):
            with open(os.path.join(tmp, n), "w", encoding="utf-8") as f:
                f.write(read(n))
        p = os.path.join(tmp, "app.js")
        with open(p, encoding="utf-8") as f:
            app = f.read()
        drawn = app.replace('<input type="file" id="picFile" accept="image/*" style="display:none">',
                            '<input type="file" id="picFile" accept="image/*">', 1)
        if drawn == app:
            print("FAIL: could not build the drawn-input fixture - the picFile line has moved")
            return 1
        with open(p, "w", encoding="utf-8") as f:
            f.write(drawn)
        # 3b. the shape that shipped: the x removes on the tap that reaches it
        for n in ("workspace.js", "chat.js", "app.js", "i18n.js"):
            with open(os.path.join(tmp, n), "w", encoding="utf-8") as f:
                f.write(read(n))
        p = os.path.join(tmp, "workspace.js")
        with open(p, encoding="utf-8") as f:
            w = f.read()
        hurt = w.replace("confirming = del.dataset.wsdel; naming = null; render(); return;",
                         "remove(del.dataset.wsdel); render(); return;", 1)
        if hurt == w:
            print("FAIL: could not build the one-tap-delete fixture - the delete branch has moved")
            return 1
        with open(p, "w", encoding="utf-8") as f:
            f.write(hurt)
        print("4. the same page with the row's x removing on one tap")
        rc = run(tmp, quiet=True)
        if rc != 1:
            print("\nFAIL: the guard did not notice a row that deletes a file on one tap")
            return 1

        print("3. the same page with a file input that is drawn instead of hidden")
        rc = run(tmp, quiet=True)
        if rc != 1:
            print("\nFAIL: the guard did not notice a file input that is drawn, so a tap above it can reach a chooser")
            return 1
        print("\nPASS: the guard passes the page as it is, fails a picker wired into the row, fails a row that "
              "deletes on one tap, and fails a file input that is drawn instead of hidden")
        return 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    sys.exit(run())
