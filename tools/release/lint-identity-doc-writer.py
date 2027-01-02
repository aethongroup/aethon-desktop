#!/usr/bin/env python3
"""The identity document is written by ONE writer, and no workflow writes it beside that writer.

WHY THIS EXISTS. On 2027-01-02 fifteen of nineteen live Android rows could not prove which build they are. There was no
shared writer: each product composed assets/version.json itself, four of them with a shell redirect, and the shape was
re-invented fifteen times and right four times. tools/release/identity-doc.py is now the writer. A writer that exists
beside fifteen private composers changes nothing, so this refuses both halves of the defect:

  a WRITE that is not the writer      any line that writes assets/version.json (or the old build-identity.json) by a
                                      redirect, tee, cp, mv or install, in a workflow that is not calling the writer on
                                      that line. A shared writer sitting beside a redirect is the failure mode: the
                                      document looks canonical and is half-composed.
  a PRODUCT that never calls it       the products whose cuts publish an APK must each call the writer with its five
                                      values, or their next cut ships whatever their old composer produced.

usage: lint-identity-doc-writer.py [--self-test] [--dir .github/workflows]
exit:  0 every writer is the writer; 1 a finding, named by file and line; 3 the tree could not be read
"""
import argparse
import glob
import os
import re
import sys

WRITER = "identity-doc.py"
DOCS = ("assets/version.json", "build-identity.json")
WRITE_OP = re.compile(r"(^|[^0-9&])>{1,2}\s*\S*(assets/version\.json|build-identity\.json)|"
                      r"\b(tee|cp|mv|install)\b[^\n]*(assets/version\.json|build-identity\.json)")
# product -> the workflow that cuts and publishes its APK. A table, not a glob, because a glob cannot tell a product's
# cut from a probe that merely mentions the file, and a table that goes stale is reported by this same check.
PRODUCTS = {
    "almahdy": "almahdy-android.yml",
    "cortex": "cortex-android-build.yml",
    "cortex-full": "cortex-android-build.yml",
    "eon": "eon-android-build.yml",
    "forge": "forge-android.yml",
    "ident": "ident-android.yml",
    "lucid": "lucid-build-android.yml",
    "nur": "nur-android.yml",
    "orbit": "orion-android.yml",
    "orion": "orion-android.yml",
    "prism": "prism-build-android.yml",
    "alhayat-room": "alhayat-room-android-publish.yml",
    "ferry": "ferry-android-release.yml",
    "majlis": "majlis-android.yml",
    "maktab-library": "maktab-android.yml",
    "hub": "datum-hub.yml",
    "datum-tv": "datum-tv-android.yml",
    "stash": "stash-release.yml",
    "redline": "redline-android-release.yml",
}


def scan(text, name):
    """[(line number, line)] where this workflow writes a document without the writer."""
    found = []
    for i, line in enumerate(text.splitlines(), 1):
        s = line.strip()
        if s.startswith("#") or WRITER in s:
            continue
        if any(d in s for d in DOCS) and WRITE_OP.search(s):
            found.append((i, s[:160]))
    return found


def self_test():
    cases = [
        ("a redirect into the canonical path is refused",
         len(scan('run: echo "{}" > android/assets/version.json', "w")), 1),
        ("tee into the old name is refused", len(scan("run: cat d.json | tee android/assets/build-identity.json", "w")), 1),
        ("a cp into the canonical path is refused", len(scan("cp /tmp/v.json app/src/main/assets/version.json", "w")), 1),
        ("a call to the writer is not a finding",
         len(scan("python3 tools/release/identity-doc.py write --assets a --product p --version 1 --commit abc1234", "w")), 0),
        ("a comment is not a finding", len(scan("# writes assets/version.json next", "w")), 0),
        ("reading the document is not a finding", len(scan("python3 tools/release/apk-identity-schema.py --apk a.apk", "w")), 0),
        ("the old name alone is not a finding without a write", len(scan("grep build-identity.json app.apk", "w")), 0),
    ]
    bad = 0
    for name, got, want in cases:
        if got != want:
            print(f"FAIL self-test: {name} -> {got}, wanted {want}")
            bad += 1
    if bad:
        print(f"identity-doc-writer self-test: FAILED ({bad} of {len(cases)})")
        return 1
    print(f"identity-doc-writer self-test: {len(cases)} passed")
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--dir", default=".github/workflows")
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    files = sorted(glob.glob(os.path.join(a.dir, "*.yml")))
    if not files:
        print(f"COULD-NOT-RUN: no workflows under {a.dir}, so nothing was read")
        return 3
    bad = 0
    for f in files:
        text = open(f, encoding="utf-8", errors="replace").read()
        for lineno, line in scan(text, f):
            bad += 1
            print(f"FAIL [writes-beside-the-writer] {f}:{lineno}: {line}")
    for product, wf in sorted(PRODUCTS.items()):
        path = os.path.join(a.dir, wf)
        if not os.path.exists(path):
            bad += 1
            print(f"FAIL [product-workflow-absent] {product}: {wf} is not in the tree, so nothing writes its document")
            continue
        if WRITER not in open(path, encoding="utf-8", errors="replace").read():
            bad += 1
            print(f"FAIL [product-does-not-call-the-writer] {product}: {wf} never calls {WRITER}, so its next cut "
                  f"ships whatever its own composer produced")
    print(f"identity-doc-writer: {len(files)} workflow(s), {len(PRODUCTS)} product row(s), {bad} finding(s)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
