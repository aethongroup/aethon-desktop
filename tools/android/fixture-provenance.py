#!/usr/bin/env python3
"""Say whether a committed proof APK still describes this tree.

A proof fixture (an APK built with a proof feed base, committed so tools/android/self-update-proof.sh has
something to install) is a statement about the updater code that was in the tree when it was built. Edit
Updater.java and the statement becomes a claim about code that no longer exists - the proof would pass
against yesterday's implementation, which is the defect these gates exist to catch, one level down.

So the sidecar beside the fixture records the sha256 of each updater source at build time, and this
recomputes them. Equal: the fixture still describes this tree. Different or missing: exit 1, so the caller
reports COULD-NOT-RUN rather than a verdict about a photograph.

Usage: fixture-provenance.py gate-input/CORTEX-5.16.24-proof.updater.json
"""
import hashlib
import json
import os
import sys


def self_test():
    """Plant each case and check the direction, because a refusal nobody has seen fire may not work.

    The four things this file can be asked to decide: a fixture that matches, a hash that moved, a file the
    fixture names that the tree no longer has, and a sidecar with nothing to check. The first must pass and
    the other three must refuse - a checker that passes everything would look identical from the outside
    until a stale fixture shipped a proof about code that no longer exists.
    """
    import tempfile

    bad = 0
    tmp = tempfile.mkdtemp()
    src = os.path.join(tmp, "Updater.java")
    with open(src, "w", encoding="utf-8") as fh:
        fh.write("class Updater {}\n")
    good = hashlib.sha256(open(src, "rb").read()).hexdigest()

    def sidecar(name, sources):
        path = os.path.join(tmp, name)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump({"apk": "X.apk", "built_from": "test", "feed_base": "test", "updater_sources": sources}, fh)
        return path

    cases = [
        ("a fixture whose sources match", sidecar("ok.json", {src: good}), 0),
        ("a hash that moved", sidecar("stale.json", {src: "0" * 64}), 1),
        ("a file the fixture names and the tree lacks", sidecar("gone.json", {os.path.join(tmp, "Gone.java"): good}), 1),
        ("a sidecar with nothing to check", sidecar("empty.json", {}), 1),
        ("a sidecar that is not there", os.path.join(tmp, "absent.json"), 1),
    ]
    for label, path, want in cases:
        rc = main(["fixture-provenance.py", path])
        if rc == want:
            print(f"PASS self-test: {label} exits {want}")
        else:
            print(f"SELF-TEST FAIL: {label} exited {rc}, expected {want}")
            bad = 1
    for name in os.listdir(tmp):
        os.unlink(os.path.join(tmp, name))
    os.rmdir(tmp)
    return bad


def main(argv):
    if len(argv) != 2:
        print("COULD-NOT-RUN: usage: fixture-provenance.py <sidecar.json>")
        return 1
    sidecar = argv[1]
    if not os.path.isfile(sidecar):
        print(f"COULD-NOT-RUN: no fixture sidecar at {sidecar}")
        return 1
    with open(sidecar, encoding="utf-8") as fh:
        data = json.load(fh)
    recorded = data.get("updater_sources") or {}
    if not recorded:
        print("COULD-NOT-RUN: the fixture sidecar records no updater sources, so it cannot be checked")
        return 1

    bad = []
    for path, want in sorted(recorded.items()):
        if not os.path.isfile(path):
            bad.append(f"{path}: recorded in the fixture, absent from the tree")
            continue
        with open(path, "rb") as fh:
            got = hashlib.sha256(fh.read()).hexdigest()
        if got != want:
            bad.append(f"{path}: fixture {want[:12]}, tree {got[:12]}")

    if bad:
        print("COULD-NOT-RUN: the proof fixture was built from different updater sources than this tree has:")
        for line in bad:
            print("  " + line)
        print(
            "Rebuild the fixture from "
            + os.environ.get("GITHUB_SHA", "this commit")
            + " and commit it with a new sidecar."
        )
        return 1

    print(f"fixture describes this tree: {len(recorded)} updater sources match")
    print("fixture built from: " + str(data.get("built_from", "unknown")))
    print("fixture feed base:  " + str(data.get("feed_base", "unknown")))
    print("fixture apk:        " + str(data.get("apk", "unknown")))
    return 0


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--self-test":
        sys.exit(self_test())
    sys.exit(main(sys.argv))
