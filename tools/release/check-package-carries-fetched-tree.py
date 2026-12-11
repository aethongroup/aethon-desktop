#!/usr/bin/env python3
"""Is the page inside a built package the tree its fetcher actually fetched?

    check-package-carries-fetched-tree.py --asar-dir rb

The desktop release reads the packaged page back and compares its <meta name="build"> stamp with the
shell the site served at fetch time. A stamp is a claim the page makes about itself, and the files
beside it - the manifest, the privacy and terms pages - are never read at all. On 2026-12-11 the
Al-Hayat package's embedded manifest.webmanifest had to be compared to the deployment by hand,
because nothing in the release did it.

This is the offline half of that guard, and it is the half that belongs in a release gate: every file
the fetcher recorded in renderer/build-identity.json must be in the package with exactly the byte
count and sha256 the fetcher wrote down. It compares the package to the fetch record, not to a live
address, because a gate that compares to a moving alias goes red when somebody else deploys - which
teaches people to ignore it.

The other half, "is this installed app's page older than what the site serves now", is a question a
person asks about an install, not a build, and it belongs in its own row as information rather than
as a failure. It is not this script.

Three answers, kept apart:
  0  every recorded file is in the package, byte for byte
  1  a recorded file is missing from the package or differs from the record
  3  there is no fetch record to check against (the product's fetcher writes none)

Answer 3 is not a pass. It prints the gap by name so it cannot be mistaken for one.
"""

import argparse
import hashlib
import json
import os
import sys

# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
sys.path.insert(0, __file__.rsplit("/tools/", 1)[0] + "/tools/ci")
try:
    from utf8stdio import *  # noqa: F401,F403
except Exception:  # pragma: no cover - the guard is best effort, the run must not die for it
    for _stream in (sys.stdout, sys.stderr):
        try:
            _stream.reconfigure(encoding="utf-8", errors="backslashreplace")
        except Exception:
            pass


def sha(b):
    return hashlib.sha256(b).hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--asar-dir", required=True, help="directory the asar was extracted into")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    root = a.asar_dir.rstrip("/")
    ident_path = os.path.join(root, "renderer", "build-identity.json")

    if not os.path.exists(ident_path):
        print("COULD-NOT-RUN: the package carries no renderer/build-identity.json, so there is no fetch "
              "record to check it against. This product's fetcher records none: the package was not "
              "verified against what was fetched, which is a gap in the fetcher and not a fault in the "
              "package.")
        return 3
    try:
        with open(ident_path, encoding="utf-8") as f:
            ident = json.load(f)
    except Exception as e:
        print("COULD-NOT-RUN: renderer/build-identity.json could not be read (%s: %s)" % (type(e).__name__, e))
        return 3

    recorded = list(ident.get("files") or [])
    page = ident.get("page")
    if page and not any(f.get("path") == page.get("path") for f in recorded):
        recorded.append(page)
    if not recorded:
        print("COULD-NOT-RUN: build-identity.json records no files, so there was nothing to compare")
        return 3

    print("fetch record: %s, shell %s, fetched from %s, %d file(s) recorded"
          % (ident_path, ident.get("shellStamp", "?"), ident.get("fetchedFrom", "?"), len(recorded)))

    verdict, rows = 0, []
    for f in recorded:
        rel = f.get("path") or ""
        want_sha, want_bytes = f.get("sha256"), f.get("bytes")
        local = os.path.join(root, "renderer", rel)
        try:
            with open(local, "rb") as fh:
                body = fh.read()
        except OSError:
            rows.append({"path": rel, "state": "missing"})
            print("%-26s MISSING: the fetch record names it and the package does not carry it" % rel)
            verdict = 1
            continue
        got_sha, got_bytes = sha(body), len(body)
        same = got_sha == want_sha and (want_bytes is None or got_bytes == want_bytes)
        rows.append({"path": rel, "state": "match" if same else "differs",
                     "recorded_sha256": want_sha, "package_sha256": got_sha,
                     "recorded_bytes": want_bytes, "package_bytes": got_bytes})
        print("%-26s %s bytes sha256 %s | record %s bytes sha256 %s | %s"
              % (rel, got_bytes, got_sha[:16], want_bytes, str(want_sha)[:16], "MATCH" if same else "DIFFERS"))
        if not same and verdict == 0:
            verdict = 1

    # The manifest is the file that carried the sentence nobody had compared. Print what ships, so the
    # line that a person would read in an installed app is in the log rather than in someone's memory.
    man = os.path.join(root, "renderer", "manifest.webmanifest")
    if os.path.exists(man):
        try:
            with open(man, encoding="utf-8") as fh:
                d = json.load(fh)
            desc = d.get("description")
            if desc:
                print("manifest description that ships: %s" % desc)
        except Exception as e:
            print("manifest: could not be parsed (%s: %s), so what it says was not read" % (type(e).__name__, e))

    if a.json:
        print(json.dumps({"verdict": verdict, "rows": rows}, ensure_ascii=False))
    if verdict == 0:
        print("PASS: the package carries every file its fetcher recorded, byte for byte")
    else:
        print("FAIL: the package does not carry the tree its fetcher recorded - an installed app would show something other than what was fetched")
    return verdict


if __name__ == "__main__":
    sys.exit(main())
