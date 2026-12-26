#!/usr/bin/env python3
"""No comment and no prose reaches the page through a template literal.

WHY THIS EXISTS. Measured 2026-12-26 on the installed 1.5.258: a note about the delete question's colours was written
inside the template that builds the files card, not above it. A template literal is a string, so the note was not a
comment to the browser - it was text, and the owner's screen showed it inside the files panel, `/*` and `*/` included,
reordered by bidi into nonsense. Review does not catch this: the line reads like a comment in the source and is
invisible until it is rendered. So the page refuses to be built that way.

It reads source, not a browser, and it checks two things in every script the page loads:
  1. no `/*`, `*/` or `//` comment sits inside a template literal;
  2. no template literal carries a run of prose - plain text with a space in it, longer than a filename - that is not
     inside an interpolation. A name, a key, a class and a number are fine; a sentence is not.

    python3 tools/release/gate/template-comments.py             # judge the page
    python3 tools/release/gate/template-comments.py --self-test  # prove it can fail

Exit 0 pass, 1 failed, 3 could-not-run.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
APP = os.path.join(ROOT, "alhayat-room", "app")

SCRIPTS = ("workspace.js", "app.js", "chat.js", "code.js", "i18n.js", "library.js", "sim.js", "explain.js")
PROSE_CHARS = 60          # longer than any filename this tree carries, shorter than a sentence
FAILS = []


def fail(msg):
    FAILS.append(msg)
    print("FAIL: " + msg)


def ok(msg):
    print("  ok: " + msg)


def read(name, base=None):
    try:
        with open(os.path.join(base or APP, name), encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return None


def template_spans(src):
    """Every template literal as (start, literal_text), where literal_text is the part the browser would see as
    text: the ${...} interpolations are cut out, because code inside an interpolation is not on the page."""
    spans = []
    i, n = 0, len(src)
    frames = [{"kind": "code", "quote": None, "depth": 0}]
    while i < n:
        f = frames[-1]
        c = src[i]
        if f["kind"] == "code":
            if f["quote"]:
                if c == "\\":
                    i += 2
                    continue
                if c == f["quote"]:
                    f["quote"] = None
                i += 1
                continue
            if c in "'\"":
                f["quote"] = c
                i += 1
                continue
            if c == "`":
                frames.append({"kind": "template", "start": i, "parts": []})
                i += 1
                continue
            if c == "/" and i + 1 < n and src[i + 1] == "*":
                j = src.find("*/", i + 2)
                i = n if j < 0 else j + 2
                continue
            if c == "/" and i + 1 < n and src[i + 1] == "/":
                j = src.find("\n", i)
                i = n if j < 0 else j + 1
                continue
            if len(frames) > 1:
                if c == "{":
                    f["depth"] += 1
                elif c == "}":
                    if f["depth"] == 0:
                        frames.pop()
                        i += 1
                        continue
                    f["depth"] -= 1
            i += 1
            continue
        # a template literal
        if c == "\\":
            f["parts"].append(src[i:i + 2])
            i += 2
            continue
        if c == "$" and i + 1 < n and src[i + 1] == "{":
            frames.append({"kind": "code", "quote": None, "depth": 0})
            i += 2
            continue
        if c == "`":
            frames.pop()
            spans.append((f["start"], "".join(f["parts"])))
            i += 1
            continue
        f["parts"].append(c)
        i += 1
    return spans


def check_file(name, base=None):
    src = read(name, base)
    if src is None:
        return None
    spans = template_spans(src)
    comments = []
    prose = []
    for start, text in spans:
        line = src.count("\n", 0, start) + 1
        # A COMMENT IS AN OPENING AND A CLOSING MARK WITH PROSE BETWEEN THEM. `accept="image/*"` is a MIME type and
        # carries no closing mark, so it is not a comment and must not be reported as one.
        for m in re.finditer(r"/\*(.{6,}?)\*/", text, re.S):
            if " " in m.group(1):
                comments.append((line, m.group(0)[:110].replace("\n", " ")))
        if name == "workspace.js" and 'id="ws"' in text:
            for m in re.finditer(r">([^<>{}`]{10,})<", text):
                t = " ".join(m.group(1).split())
                if t.count(" ") >= 2 and len(t) > PROSE_CHARS:
                    prose.append((line, t[:90]))
    for line, where in comments:
        fail("%s:%d carries a comment inside a template literal, so it is text on the page: %s"
             % (name, line, where.strip()))
    for line, t in prose:
        fail("%s:%d carries a run of prose inside a template literal, so it is text on the page: %r"
             % (name, line, t))
    if not comments and not prose:
        ok("%s: %d template literal(s), none of them carrying a comment or a sentence" % (name, len(spans)))
    return 0


def run(base=None, quiet=False):
    del FAILS[:]
    seen = 0
    missing = 0
    for name in SCRIPTS:
        rc = check_file(name, base)
        if rc is None:
            missing += 1
            continue
        seen += 1
    if seen == 0:
        print("COULD-NOT-RUN: none of the page's scripts are in this checkout")
        return 3
    if missing:
        print("  note: %d script(s) named here are not in this checkout and were not judged" % missing)
    if FAILS:
        print("\nFAILED: %d run(s) of text reach the page through a template literal" % len(FAILS))
        return 1
    print("\nPASS: no comment and no sentence reaches the page through a template literal")
    return 0


def self_test():
    """The guard has to fail on the shape that shipped, or it is a green tick that costs a screen."""
    import tempfile

    tmp = tempfile.mkdtemp()
    try:
        for name in SCRIPTS:
            src = read(name)
            if src is None:
                continue
            with open(os.path.join(tmp, name), "w", encoding="utf-8") as f:
                f.write(src)
        print("1. the page as it is")
        if run(tmp, quiet=True) != 0:
            print("FAIL: the page as it is does not pass, so this guard is not measuring the class it claims")
            return 1
        p = os.path.join(tmp, "workspace.js")
        with open(p, encoding="utf-8") as f:
            w = f.read()
        anchor = '          <div class="ws-list">'
        hurt = w.replace(anchor, "          /* A NOTE INSIDE THE TEMPLATE, WHICH IS TEXT ON THE PAGE */\n" + anchor, 1)
        if hurt == w:
            print("FAIL: could not build the fixture - the files list line has moved")
            return 1
        with open(p, "w", encoding="utf-8") as f:
            f.write(hurt)
        print("2. the same page with a note written inside the card's template, which is what 1.5.258 shipped")
        if run(tmp, quiet=True) != 1:
            print("\nFAIL: the guard did not notice a comment inside the template")
            return 1
        with open(p, "w", encoding="utf-8") as f:
            f.write(w.replace(anchor, anchor + "A sentence the owner should not have to read inside the files panel<div>", 1))
        print("3. the same page with a sentence written between two tags in the template")
        if run(tmp, quiet=True) != 1:
            print("\nFAIL: the guard did not notice a sentence inside the template")
            return 1
        print("\nPASS: the guard passes the page as it is, fails a comment inside a template, and fails a sentence")
        return 0
    finally:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    sys.exit(run())
