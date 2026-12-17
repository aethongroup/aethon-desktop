#!/usr/bin/env python3
"""Check the engine AARs against the digests and sizes pinned in aar.sha256.

Run before anything is unzipped: an archive that is not the one pinned here must not reach javac,
whatever its classes.jar hashes to afterwards.

    python3 tools/verify-aar.py /tmp/lib.aar /tmp/ffm.aar /tmp/common.aar

Exit 0 only when every file given is pinned and matches both its sha256 and its size. A file with
no entry is a failure, not a pass: the point is that the set is written down.
"""
import argparse
import hashlib
import os
import sys


def read_manifest(path):
    pinned = {}
    if not os.path.isfile(path):
        raise SystemExit("FAIL: no manifest at %s" % path)
    with open(path, "r", encoding="utf-8") as fh:
        for raw in fh:
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split()
            if len(parts) != 3:
                raise SystemExit("FAIL: %s line %r is not 'sha256  name  size'" % (path, line))
            digest, name, size = parts
            pinned[name] = (digest.lower(), int(size))
    if not pinned:
        raise SystemExit("FAIL: %s pins nothing" % path)
    return pinned


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main(argv=None):
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--manifest", default=os.path.join(here, os.pardir, "aar.sha256"))
    args = ap.parse_args(argv)

    pinned = read_manifest(args.manifest)
    checked = 0
    failures = []

    for path in args.files:
        name = os.path.basename(path)
        if not os.path.isfile(path):
            failures.append("%s is not there" % name)
            continue
        entry = pinned.get(name)
        if entry is None:
            failures.append("%s is not pinned in aar.sha256 - an archive nobody pinned is not "
                            "compiled into an APK that ships" % name)
            continue
        want_hash, want_size = entry
        got_size = os.path.getsize(path)
        if got_size != want_size:
            failures.append("%s is %d bytes, the pin says %d - a short download or a different "
                            "artifact" % (name, got_size, want_size))
            continue
        got_hash = sha256_of(path)
        if got_hash != want_hash:
            failures.append("%s has sha256 %s, the pin says %s" % (name, got_hash, want_hash))
            continue
        checked += 1
        print("  aar ok: %s (%d bytes)" % (name, got_size))

    for why in failures:
        print("FAIL: " + why)
    if failures:
        return 1
    print("aar: %d of %d match their pinned sha256 and size" % (checked, len(pinned)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
