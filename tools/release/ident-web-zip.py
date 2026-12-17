#!/usr/bin/env python3
"""Zip the IDENT web tree into the artifact the download router serves.

The tree is a site; the release is a file. This is the file, built from a list rather than from a walk, so
what ships is a decision: the served tree and nothing else. build.mjs and README.md are the tree's own
tooling and documentation - they are in the repository, they are not part of what a person installs, and
they are excluded from the build id for the same reason, so leaving them out here keeps the zip and the id
telling the same story about what the build is.

Deterministic on purpose: every entry is written with the same timestamp and in sorted order, so the same
tree produces the same bytes and the same sha256. A tag is a promise about bytes (tools/release/
publish-web-release.mjs refuses to replace an asset under an existing tag), and a zip that differs between
two runs of the same tree would make that refusal fire on a correct rebuild.

  python3 tools/release/ident-web-zip.py --tree ident-web --out /tmp
  python3 tools/release/ident-web-zip.py --tree ident-web --out /tmp --check   (print name, size, sha256)

Prints the zip path and its sha256; exits 1 if the tree is missing a file that must ship.
"""
import argparse, hashlib, json, os, re, sys, zipfile

# What a person installs. Not a walk: a walk would ship whatever the next tool happened to leave behind.
SHIPS = [
    "index.html",
    "manifest.webmanifest",
    "sw.js",
    "version.json",
    "config.js",
    "catalog.js",
    "i18n/index.json",
    "_worker.js",
    "_headers",
    "icon-192.png",
    "icon-512.png",
    "icon-maskable.png",
    "apple-touch-icon.png",
]
FIXED_TIME = (2026, 1, 1, 0, 0, 0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tree", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--check", action="store_true", help="print the artifact's identity and write nothing")
    a = ap.parse_args()

    stamp_path = os.path.join(a.tree, "version.json")
    if not os.path.exists(stamp_path):
        sys.exit("FAIL: %s has no version.json, so there is no build to name the artifact after" % a.tree)
    stamp = json.load(open(stamp_path, encoding="utf-8"))
    build = stamp.get("build") or ""
    if not build.startswith("v"):
        sys.exit("FAIL: version.json carries no build id (read %r)" % build)

    index_path = os.path.join(a.tree, "i18n", "index.json")
    try:
        with open(index_path, encoding="utf-8") as fh:
            languages = json.load(fh)["languages"]
    except (OSError, ValueError, KeyError, TypeError) as exc:
        sys.exit("FAIL: cannot read the shipped language index: %s" % exc)
    if not isinstance(languages, list) or not languages or any(
        not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*", code)
        for code in languages
    ) or len(set(languages)) != len(languages):
        sys.exit("FAIL: i18n/index.json must name a nonempty, unique list of language codes")
    ships = sorted(SHIPS + ["i18n/" + code + ".json" for code in languages])
    missing = [f for f in ships if not os.path.isfile(os.path.join(a.tree, f))]
    if missing:
        sys.exit("FAIL: the tree is missing files that must ship: " + ", ".join(missing))

    name = "ident-%s-web.zip" % build
    out = os.path.join(a.out, name)
    if a.check:
        if not os.path.exists(out):
            sys.exit("FAIL: %s does not exist" % out)
    else:
        os.makedirs(a.out, exist_ok=True)
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for f in ships:
                info = zipfile.ZipInfo(f, date_time=FIXED_TIME)
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                with open(os.path.join(a.tree, f), "rb") as fh:
                    z.writestr(info, fh.read())

    data = open(out, "rb").read()
    print(out)
    print("size %d" % len(data))
    print("sha256 %s" % hashlib.sha256(data).hexdigest())
    print("build %s server %s version %s" % (build, stamp.get("server") or "none", stamp.get("version") or "?"))


if __name__ == "__main__":
    main()
