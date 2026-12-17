#!/usr/bin/env python3
"""Prove tools/verify-aar.py fails when it should.

A pin that cannot be shown to fail is a pin nobody can trust, so each case here breaks the input on
purpose and checks the exact refusal. No network, no JVM.

    python3 tests/verify-aar-selftest.py
"""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, os.pardir, "tools", "verify-aar.py")

passes = 0
fails = 0

BODY = b"a stand-in for an engine archive\n" * 40


def check(name, ok, detail=""):
    global passes, fails
    if ok:
        passes += 1
        print("PASS " + name)
    else:
        fails += 1
        print("FAIL " + name + " -> " + detail)


def run(manifest, files):
    cmd = [sys.executable, TOOL] + files + ["--manifest", manifest]
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    return p.returncode, p.stdout.decode("utf-8", "replace")


def fixture(tmp, name="engine-1.0.aar", body=BODY, pin_body=None, also_pin=()):
    """A directory with one archive written and a manifest pinning it.

    pin_body is what the manifest claims: pass it when the file on disk is meant to disagree with
    the pin, which is the whole point of cases B and D.
    """
    path = os.path.join(tmp, name)
    if body is not None:
        with open(path, "wb") as fh:
            fh.write(body)
    claimed = body if pin_body is None else pin_body
    digest = hashlib.sha256(claimed if claimed is not None else b"").hexdigest()
    size = len(claimed) if claimed is not None else 0
    manifest = os.path.join(tmp, "aar.sha256")
    with open(manifest, "w", encoding="utf-8") as fh:
        fh.write("# a test manifest\n")
        fh.write("%s  %s  %d\n" % (digest, name, size))
        for extra, extra_body in also_pin:
            fh.write("%s  %s  %d\n" % (hashlib.sha256(extra_body).hexdigest(), extra, len(extra_body)))
    return manifest, path


def workflow_aar_args(workflow_text):
    """The archive paths stash-build.yml hands to verify-aar.py, by basename."""
    for line in workflow_text.splitlines():
        s = line.strip()
        if "verify-aar.py" in s and not s.startswith("#"):
            parts = s.split()
            i = next(i for i, p in enumerate(parts) if p.endswith("verify-aar.py"))
            return [os.path.basename(p) for p in parts[i + 1:]]
    return None


def main():
    # A: the pinned file, untouched.
    tmp = tempfile.mkdtemp(prefix="aar-a-")
    manifest, path = fixture(tmp)
    code, out = run(manifest, [path])
    check("aar-pin-passes", code == 0 and "aar ok: engine-1.0.aar" in out, out.strip())
    shutil.rmtree(tmp, ignore_errors=True)

    # B: one byte different, same size. A pin that only looked at the size would pass here.
    tmp = tempfile.mkdtemp(prefix="aar-b-")
    manifest, path = fixture(tmp, body=b"Z" + BODY[1:], pin_body=BODY)
    code, out = run(manifest, [path])
    check("aar-pin-catches-a-bent-byte", code == 1 and "sha256" in out, out.strip())
    shutil.rmtree(tmp, ignore_errors=True)

    # C: a file that was never pinned. Silence here is how an unpinned artifact gets compiled in.
    tmp = tempfile.mkdtemp(prefix="aar-c-")
    manifest, path = fixture(tmp)
    stranger = os.path.join(tmp, "engine-2.0.aar")
    with open(stranger, "wb") as fh:
        fh.write(b"another archive\n")
    code, out = run(manifest, [stranger])
    check("aar-pin-refuses-what-is-not-pinned", code == 1 and "not pinned" in out, out.strip())
    shutil.rmtree(tmp, ignore_errors=True)

    # D: a short download. Size is checked before the hash, so the message names the real problem.
    tmp = tempfile.mkdtemp(prefix="aar-d-")
    manifest, path = fixture(tmp, body=BODY[:33], pin_body=BODY)
    code, out = run(manifest, [path])
    check("aar-pin-catches-a-short-file", code == 1 and "bytes, the pin says" in out, out.strip())
    shutil.rmtree(tmp, ignore_errors=True)

    # E: pinned but not on disk. The build needs all three, so a missing one is a failure, not a skip.
    tmp = tempfile.mkdtemp(prefix="aar-e-")
    manifest, path = fixture(tmp, also_pin=(("engine-2.0.aar", b"pinned and absent\n"),))
    code, out = run(manifest, [path, os.path.join(tmp, "engine-2.0.aar")])
    check("aar-pin-catches-a-missing-file", code == 1 and "is not there" in out, out.strip())
    shutil.rmtree(tmp, ignore_errors=True)

    # F: no manifest at all.
    tmp = tempfile.mkdtemp(prefix="aar-f-")
    manifest, path = fixture(tmp)
    code, out = run(os.path.join(tmp, "nope.sha256"), [path])
    check("aar-pin-needs-a-manifest", code != 0 and "no manifest" in out, out.strip())
    shutil.rmtree(tmp, ignore_errors=True)

    # G: the workflow and the manifest name the same archives. The first version of this pin asked
    # the workflow for /tmp/lib.aar while aar.sha256 pinned library-0.18.1.aar, so every real build
    # failed on names that agreed only in the author's head - and the self-tests passed, because
    # they made up their own names. A pin whose caller names a different file checks nothing.
    root = os.path.join(HERE, os.pardir, os.pardir)
    with open(os.path.join(root, ".github", "workflows", "stash-build.yml"), encoding="utf-8") as fh:
        names = workflow_aar_args(fh.read())
    pinned = set()
    with open(os.path.join(HERE, os.pardir, "aar.sha256"), encoding="utf-8") as fh:
        for raw in fh:
            parts = raw.split()
            if len(parts) == 3 and not raw.strip().startswith("#"):
                pinned.add(parts[1])
    missing = [n for n in (names or []) if n not in pinned]
    check("aar-pin-names-match-the-workflow", bool(names) and not missing,
          "the workflow asks for %r, aar.sha256 pins %r" % (names, sorted(pinned)))

    # H: and that reading catches the shape that shipped, so the check above cannot pass by looking
    # at nothing.
    shipped = workflow_aar_args("python3 stash-android-src/tools/verify-aar.py /tmp/lib.aar /tmp/ffm.aar")
    check("aar-pin-names-check-bites",
          shipped == ["lib.aar", "ffm.aar"] and [n for n in shipped if n not in pinned] == shipped,
          repr(shipped))


    print("RESULT pass=%d fail=%d" % (passes, fails))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
