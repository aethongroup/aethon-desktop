#!/usr/bin/env python3
"""Tap the nth text field on screen, by its own bounds.

    python3 tools/android/tap-field.py [--index 0 | --desc field:name] [--timeout 20] [--dump]

--desc finds the field by its own content description, which is better than counting when the screen says
which field is which: the Al-Hayat room's door names its two inputs "field:name" and "field:pin".

A field has no label to tap. tools/android/tap-text.py finds a control by the words on it, and that is the
right way to press a button - but a text input carries a placeholder, and a WebView does not expose a
placeholder as text or as a content description. Run 50541438227 on the Al-Hayat room's door found every
word on the screen (ادخل, نسيت الـ PIN؟, the credit line) and neither placeholder, so the walk stopped one
tap short of the room it was there to photograph.

So this reads the same accessibility tree and taps the nth node whose class is an EditText, at the centre of
its own bounds. Exit 3 when there is no such node: that is COULD-NOT-RUN - the harness could not find its
target - and never a verdict about the app.
"""
import os
import re
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET

if "--self-test" in sys.argv[1:]:
    """One case per refusal this file can raise, each run through the real entry point.

    The refusals are the whole value of this tool: a dump that cannot be read is not a screen with no fields,
    a field with no bounds cannot be tapped, and a description the screen does not carry is a harness that has
    the wrong idea about the screen rather than a verdict about the app. Each case builds the smallest dump that
    provokes one of them, puts a stub `adb` on PATH that answers with it, and runs this file as a child process,
    so what is proved is the sentence and the exit code rather than a copy of the logic.

    The stub is the point: nothing here needs a device, and no case can pass by reaching one.
    """
    tally = {"cases": 0, "problems": 0}

    def st_ok(name, passed, detail=""):
        tally["cases"] += 1
        if not passed:
            tally["problems"] += 1
        print(("ok   " if passed else "not ok ") + name + ((" - " + detail) if detail else ""))

    def run(dump_text, *argv, timeout="1"):
        with tempfile.TemporaryDirectory() as d:
            dump = os.path.join(d, "ui.xml")
            with open(dump, "w", encoding="utf-8") as fh:
                fh.write(dump_text)
            taps = os.path.join(d, "taps.txt")
            bin_dir = os.path.join(d, "bin")
            os.makedirs(bin_dir)
            stub = os.path.join(bin_dir, "adb")
            with open(stub, "w", encoding="utf-8") as fh:
                fh.write("#!/bin/sh\n"
                         "case \"$*\" in\n"
                         "  *uiautomator*dump*) exit 0 ;;\n"
                         "  *\"cat \"*) cat %s ;;\n"
                         "  *input*tap*) echo \"$*\" >> %s; exit 0 ;;\n"
                         "  *) exit 0 ;;\n"
                         "esac\n" % (dump, taps))
            os.chmod(stub, 0o755)
            env = dict(os.environ)
            env["PATH"] = bin_dir + os.pathsep + env.get("PATH", "")
            proc = subprocess.run([sys.executable, os.path.abspath(__file__), "--timeout", timeout, *argv],
                                  capture_output=True, text=True, env=env)
            recorded = ""
            if os.path.exists(taps):
                recorded = open(taps, encoding="utf-8").read()
            return proc.returncode, (proc.stdout or "") + (proc.stderr or ""), recorded

    GOOD = """<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node class="android.widget.EditText" text="saeed" bounds="[60,520][660,600]"/>
  <node class="android.widget.EditText" text="" bounds="[60,630][660,700]"/>
</hierarchy>
"""
    NOBOUNDS = """<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node class="android.widget.EditText" text="" bounds=""/>
</hierarchy>
"""
    NAMED = """<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node class="android.widget.EditText" content-desc="field:name" text="" bounds="[60,520][660,600]"/>
  <node class="android.widget.EditText" content-desc="field:pin" text="" bounds="[60,630][660,700]"/>
</hierarchy>
"""

    rc, out, taps = run("this is not xml\n", "--index", "0")
    st_ok("a dump that cannot be parsed is refused, not read as a screen with no fields",
          rc == 3 and "could not be parsed" in out, "exit %d" % rc)

    rc, out, taps = run(GOOD, "--index", "2")
    st_ok("an index past the fields on screen is refused, and the sentence counts them",
          rc == 3 and "carries 2 text field(s)" in out, "exit %d" % rc)

    rc, out, taps = run(NOBOUNDS, "--index", "0")
    st_ok("a field with no bounds cannot be tapped",
          rc == 3 and "carries bounds" in out, "exit %d" % rc)

    rc, out, taps = run(NAMED, "--desc", "field:pin", "--dump")
    st_ok("a field is found by the description the screen gives it, and tapped at its centre",
          rc == 0 and "tapped field 1 at 360,665" in out and "input tap 360 665" in taps,
          "exit %d, %s" % (rc, out.strip()[:70]))

    rc, out, taps = run(NAMED, "--desc", "field:telephone")
    st_ok("a description nothing carries is refused, rather than tapping the first field instead",
          rc == 3 and "no text field carries the description" in out, "exit %d" % rc)

    rc, out, taps = run(GOOD, "--index", "1", "--dump")
    st_ok("the second field is tapped where it is, not where the first one was",
          rc == 0 and "tapped field 2 at 360,665" in out and "input tap 360 665" in taps,
          "exit %d, %s" % (rc, out.strip()[:70]))

    print("self-test: %d of %d case(s) passed" % (tally["cases"] - tally["problems"], tally["cases"]))
    sys.exit(1 if tally["problems"] else 0)



def dump():
    subprocess.run(["adb", "shell", "uiautomator", "dump", "/sdcard/ui.xml"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    out = subprocess.run(["adb", "shell", "cat", "/sdcard/ui.xml"], capture_output=True, text=True)
    return out.stdout


def fields(xml, desc=None):
    try:
        root = ET.fromstring(xml)
    except Exception:
        return None
    nodes = [n for n in root.iter("node") if "EditText" in (n.get("class") or "")]
    if desc:
        named = [n for n in nodes if desc in (n.get("content-desc") or "")]
        return named
    return nodes


def main():
    args = sys.argv[1:]
    idx = 0
    if "--index" in args:
        idx = int(args[args.index("--index") + 1])
    desc = None
    if "--desc" in args:
        desc = args[args.index("--desc") + 1]
    timeout = 20
    if "--timeout" in args:
        timeout = int(args[args.index("--timeout") + 1])
    deadline = time.time() + timeout
    while True:
        nodes = fields(dump(), desc)
        if nodes is None:
            print("COULD-NOT-RUN: the accessibility dump could not be parsed, so no field was tapped")
            return 3
        if desc:
            if nodes:
                idx = 0
            else:
                if time.time() >= deadline:
                    print("COULD-NOT-RUN: no text field carries the description %r after %ds" % (desc, timeout))
                    return 3
                time.sleep(1)
                continue
        if len(nodes) > idx:
            b = nodes[idx].get("bounds") or ""
            m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", b)
            if not m:
                print("COULD-NOT-RUN: text field %d carries bounds %r" % (idx + 1, b))
                return 3
            x = (int(m.group(1)) + int(m.group(3))) // 2
            y = (int(m.group(2)) + int(m.group(4))) // 2
            subprocess.run(["adb", "shell", "input", "tap", str(x), str(y)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
            if "--dump" in args:
                print("tapped field %d at %d,%d" % (idx + 1, x, y))
            return 0
        if time.time() >= deadline:
            print("COULD-NOT-RUN: the screen carries %d text field(s) after %ds and the walk wanted number %d"
                  % (len(nodes), timeout, idx + 1))
            return 3
        time.sleep(1)


if __name__ == "__main__":
    sys.exit(main())
