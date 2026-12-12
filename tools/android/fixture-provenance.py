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
    sys.exit(main(sys.argv))
