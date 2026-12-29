#!/usr/bin/env python3
"""Write the one document an APK carries about itself: assets/version.json.

Why this exists: on 2026-12-21 the package audit read every Android row out of its own artifact and found
five packages whose manifest states the version correctly and which carry no document a checker can read -
nur, alhayat, hub, alhayat-room and ferry. The fix is one path and one set of names
(tools/release/APK-IDENTITY-SCHEMA.md), so this writes that document from the facts the calling lane
already holds rather than letting each lane spell them again.

The rule the schema makes and this tool enforces: `build` may be null only when a `note` says why in words,
because the next reader cannot tell a shrug from a fact. A lane that passes --build "" without --note is
refused here rather than publishing a document that says nothing.

Usage:
  apk-version-doc.py --product nur --version 1.0.15 --build nur-web-v279 --commit <sha> --out assets/version.json
  apk-version-doc.py --product ferry --version 0.1.18 --build "" --note "FERRY packages no web page" --commit <sha> --out assets/version.json
  apk-version-doc.py --selftest
"""
import argparse
import json
import os
import sys

FIELDS = ("product", "version", "build", "commit", "payload")


def payload_width():
    """The payload id's width, from the one declaration (tools/release/content-id.json).

    The fallback payload below was "v" + commit[:7] with the 7 typed until 2026-12-29: a writer carrying a
    width is a second declaration of a fact the fleet keeps in one file, and the morning's cost of that is
    on the record - payload-check.sh typed 8 hex and refused EON's correct 12-hex stamp. A declaration that
    cannot be read is a refusal here, not a guess."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content-id.json')
    try:
        with open(path, encoding='utf-8') as f:
            doc = json.load(f)
    except Exception as e:
        raise SystemExit('FAIL: %s could not be read (%s), so the payload id\'s width is unknown and this '
                         'document would carry an id nothing declares' % (path, e))
    width = doc.get('payload_hex')
    if not isinstance(width, int) or width < 4:
        raise SystemExit('FAIL: tools/release/content-id.json declares no usable payload width (got %r), so '
                         'the document cannot name a payload' % (width,))
    return width


def build_doc(product, version, build, commit, payload=None, note=None, version_code=None):
    """The document, or a refusal that names the field it cannot fill."""
    if not product:
        raise SystemExit("FAIL: --product is empty, so the document cannot say what it describes")
    if not version:
        raise SystemExit("FAIL: --version is empty, so the document cannot say which version it describes")
    if not commit:
        raise SystemExit("FAIL: --commit is empty, so the document cannot name the tree it was built from")
    build = build or None
    if build is None and not note:
        raise SystemExit(
            "FAIL: build is empty and no --note says why. The schema accepts a null build only when the "
            "document says in words why there is none, because the next reader cannot tell a shrug from a fact."
        )
    if build is not None and note:
        raise SystemExit("FAIL: both --build and --note were given; a note explains an absence, it does not annotate a value")
    doc = {
        "product": product,
        "version": version,
        "build": build,
        "commit": commit,
        "payload": payload if payload is not None else "v" + commit[:payload_width()],
    }
    if note:
        doc["note"] = note
    if version_code is not None:
        doc["versionCode"] = int(version_code)
    return doc


def write(path, doc):
    d = os.path.dirname(os.path.abspath(path))
    os.makedirs(d, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2, sort_keys=False)
        f.write("\n")
    return path


def selftest():
    """A case that passes and a case that must refuse, proved both ways."""
    ok = build_doc("nur", "1.0.15", "nur-web-v279", "a" * 40)
    assert ok["build"] == "nur-web-v279" and ok["payload"] == "vaaaaaaa", ok
    assert [k for k in FIELDS if k not in ok] == [], ok
    stated = build_doc("ferry", "0.1.18", "", "b" * 40, note="no web page")
    assert stated["build"] is None and stated["note"] == "no web page", stated
    for bad in (
        dict(product="", version="1", build="x", commit="c"),
        dict(product="p", version="", build="x", commit="c"),
        dict(product="p", version="1", build="", commit=""),
        dict(product="p", version="1", build="", commit="c"),
        dict(product="p", version="1", build="x", commit="c", note="why"),
    ):
        try:
            build_doc(**bad)
        except SystemExit:
            continue
        raise AssertionError("accepted a document it should have refused: %r" % (bad,))
    print("selftest: a filled document passes, a stated absence passes, and five malformed ones refuse")


def main(argv):
    if "--selftest" in argv:
        selftest()
        return 0
    ap = argparse.ArgumentParser()
    ap.add_argument("--product", required=True)
    ap.add_argument("--version", required=True)
    ap.add_argument("--build", default="")
    ap.add_argument("--commit", required=True)
    ap.add_argument("--payload", default=None)
    ap.add_argument("--note", default=None)
    ap.add_argument("--version-code", default=None)
    ap.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    doc = build_doc(a.product, a.version, a.build, a.commit, a.payload, a.note, a.version_code)
    write(a.out, doc)
    print("wrote %s: %s" % (a.out, json.dumps(doc)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
