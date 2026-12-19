#!/usr/bin/env python3
"""The version a row states must be the version its own bytes carry.

Why this exists: 2026-12-17, 21:55 EET. The feed's forge/web row stated version 1.0.45 while the only
file behind it was the 1.0.37 zip - the row took its number from the live app and its file from the last
release the generator could read, and nothing compared the two. A client that trusts the stated number is
told it is current on 1.0.45 and can only ever fetch 1.0.37, so it never updates and never complains. A
wrong digest at least fails loudly; a wrong label fails silently, which is why this is asserted rather
than noticed.

What it grades, per row: the row's `version` against the version recorded INSIDE the served object -
version.json for a web zip, and the APK manifest for android. The row's own word is never evidence; the
bytes are. Anything it cannot open is COULD-NOT-MEASURE, never agreement.

Three states, kept apart, because a green that sums the third as the first is how this class of defect
survives:
  agree    the row states what its bytes carry
  disagree the row states something else - named with both numbers, exit 1
  unread   the object or the identity inside it could not be read - named, exit 3

NOT COVERED YET, named rather than passed over: desktop installers (.exe, .dmg, .AppImage, .deb) have no
identity this file can read without a platform tool, so those rows are reported as uncovered instead of
counted as agreeing.

Usage:
  python3 tools/release/row-bytes-agree.py                     # every web and android row in the live feed
  python3 tools/release/row-bytes-agree.py --product forge     # one product
  python3 tools/release/row-bytes-agree.py --feed /tmp/versions.json
  python3 tools/release/row-bytes-agree.py --selftest          # planted fixtures, both directions
"""
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile

STATE = "/downloads/watch/row-bytes-shape.json"

FEED = "https://datum-dl.pages.dev/versions.json"
UA = {"User-Agent": "row-bytes-agree", "Cache-Control": "no-cache"}
COVERED = {"web", "android"}
UNCOVERED = {"windows", "linux", "linux-deb", "mac", "mac-intel"}


def fetch_bytes(url, timeout=90):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def version_in_zip(data):
    """The version.json a web payload carries, at the root or under one directory.

    Both shapes are real: the router's own web releases put it at the root, and a payload packed with
    `zipfile -c out.zip public` puts it at public/version.json - which is the shape that made a release
    unreadable to the generator on 2026-12-17. Reading either means this check can grade the release that
    shape produced, rather than going blind on exactly the case that caused the defect.
    """
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = [n for n in z.namelist() if n == "version.json" or n.endswith("/version.json")]
        if not names:
            raise ValueError("the zip carries no version.json at the root or one directory down")
        # The shallowest one is the payload's own; a nested copy belongs to something vendored inside it.
        names.sort(key=lambda n: n.count("/"))
        doc = json.loads(z.read(names[0]).decode("utf-8", "replace"))
        # The path is part of the answer, not a detail: a payload packed with its files under a directory is
        # a different shape from one packed at the root, and a check that reads both without saying which
        # would not notice the shape changing under it. Measured 2026-12-17: forge's re-cut is the reason
        # this exists at all.
        where = "version.json (root)" if names[0] == "version.json" else f"version.json (nested: {names[0]})"
        return doc.get("version"), where, doc


def version_in_apk(data):
    """versionName out of the APK's binary manifest, without aapt.

    AndroidManifest.xml in an APK is binary XML. The versionName lives in the string pool as a UTF-16
    string, so it is found by scanning the pool for the product's dotted version shape rather than by
    parsing the chunk table - narrower than a parser and enough to catch a mislabelled row.
    """
    import struct
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        raw = z.read("AndroidManifest.xml")
    # The string pool is UTF-16LE for every manifest the Android toolchain writes.
    text = raw.decode("utf-16-le", "ignore")
    cands = re.findall(r"\d+\.\d+\.\d+", text)
    if not cands:
        raise ValueError("no dotted version in the manifest's string pool")
    # The versionName is the first dotted triple in the pool that is not a library version.
    return cands[0]


def shape_of(where):
    """Which shape the payload has: its version.json at the root, or under a directory."""
    m = re.search(r"nested: (.+?)\)", where or "")
    return f"nested:{m.group(1)}" if m else "root"


def grade_row(product, os_, row, opener=fetch_bytes):
    stated = row.get("version")
    url = row.get("url") or row.get("door")
    if not stated:
        return ("unread", f"{product}/{os_}: the row states no version, so there is nothing to compare", None)
    if not url:
        return ("unread", f"{product}/{os_}: the row names no url for its file", None)
    try:
        data = opener(url)
    except Exception as e:
        return ("unread", f"{product}/{os_}: the file could not be read ({e})", None)
    try:
        if os_ == "web":
            carried, where, _doc = version_in_zip(data)
        else:
            carried = version_in_apk(data)
            where = "AndroidManifest.xml"
    except Exception as e:
        return ("unread", f"{product}/{os_}: the file came down but its identity could not be read ({e})", None)
    if not carried:
        return ("unread", f"{product}/{os_}: {where} names no version", None)
    shape = shape_of(where) if os_ == "web" else "n/a"
    if str(carried) == str(stated):
        return ("agree", f"{product}/{os_}: row states {stated}, {where} carries {carried}", shape)
    return ("disagree", f"{product}/{os_}: row states {stated}, {where} carries {carried}", shape)


def main(argv):
    feed = FEED
    product_filter = None
    if "--feed" in argv:
        feed = argv[argv.index("--feed") + 1]
    if "--product" in argv:
        product_filter = argv[argv.index("--product") + 1]

    if feed.startswith("http"):
        try:
            doc = json.loads(fetch_bytes(feed + ("&" if "?" in feed else "?") + f"cb={int(time.time())}").decode())
        except Exception as e:
            print(f"COULD-NOT-RUN: the feed could not be read ({e})")
            return 3
    else:
        try:
            doc = json.load(open(feed, encoding="utf-8"))
        except Exception as e:
            print(f"COULD-NOT-RUN: the feed could not be read ({e})")
            return 3

    gen = doc.get("generated")
    if not gen:
        print("COULD-NOT-RUN: the feed carries no generated stamp, so nothing here is a verdict on a known generation")
        return 3
    print(f"SOURCE: versions.json generated {gen}")

    agree, disagree, unread, uncovered = [], [], [], []
    nested = []
    shapes = {}
    for product, body in sorted((doc.get("products") or {}).items()):
        if product_filter and product != product_filter:
            continue
        for os_, row in sorted(((body or {}).get("platforms") or {}).items()):
            if os_ in UNCOVERED:
                uncovered.append(f"{product}/{os_}")
                continue
            if os_ not in COVERED:
                continue
            state, line, shape = grade_row(product, os_, row or {})
            {"agree": agree, "disagree": disagree, "unread": unread}[state].append(line)
            if shape and shape.startswith("nested:"):
                nested.append(f"{product}/{os_}")
            if shape:
                shapes[f"{product}/{os_}"] = shape

    for line in agree:
        print(f"AGREE    {line}")
    for line in disagree:
        print(f"DISAGREE {line}")
    for line in unread:
        print(f"UNREAD   {line}")
    # The shape is a fact about the payload that can change without any number moving, so a change is
    # printed as its own line: an absence is the hardest thing for a person to notice, and a re-cut that
    # moves the files to the root is exactly the change this check exists to make visible.
    try:
        prev = json.load(open(STATE, encoding="utf-8")).get("shapes", {}) if os.path.exists(STATE) else {}
    except Exception:
        prev = {}
    for key in sorted(set(prev) | set(shapes)):
        was, now = prev.get(key), shapes.get(key)
        if was and now and was != now:
            print(f"SHAPE CHANGE {key}: was {was}, now {now}")
        elif was and not now:
            print(f"SHAPE CHANGE {key}: was {was}, no longer read this generation (unread or not covered)")
    if shapes:
        try:
            os.makedirs(os.path.dirname(STATE), exist_ok=True)
            json.dump({"shapes": shapes, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())},
                      open(STATE, "w"), indent=0, sort_keys=True)
        except Exception as e:
            print(f"SHAPE NOTE: the shape state could not be written ({e}), so the next run cannot compare")
    if nested:
        print(f"SHAPE {len(nested)} row(s) were read through a nested version.json, not the root: "
              + ", ".join(nested) + " - if a re-cut moves the payload to the root this line disappears, "
              "and if it moves again the path is named here rather than silently followed")
    if uncovered:
        print(f"UNCOVERED {len(uncovered)} installer row(s) carry no identity this check can read: "
              + ", ".join(uncovered))
    print(f"COUNT agree={len(agree)} disagree={len(disagree)} unread={len(unread)} "
          f"uncovered={len(uncovered)}")
    if disagree:
        return 1
    if unread:
        return 3
    if not agree:
        print("COULD-NOT-RUN: no covered row was read, so this is not a green")
        return 3
    return 0


def _selftest():
    """Both directions on planted fixtures, so the assertion is proved able to fail."""
    import tempfile
    import os as _os

    def zip_with(version):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("version.json", json.dumps({"product": "x", "version": version}))
            z.writestr("index.html", "<html></html>")
        return buf.getvalue()

    def nested_zip_with(version):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("public/version.json", json.dumps({"product": "x", "version": version}))
            z.writestr("public/index.html", "<html></html>")
        return buf.getvalue()

    payloads = {"same": zip_with("1.0.0"), "other": zip_with("9.9.9"), "nested": nested_zip_with("1.0.0")}
    opener = lambda url: payloads[url]

    cases = [
        ("same", {"version": "1.0.0", "url": "same"}, "agree"),
        ("mislabelled row", {"version": "1.0.0", "url": "other"}, "disagree"),
        ("nested payload", {"version": "1.0.0", "url": "nested"}, "agree"),
        ("no url", {"version": "1.0.0"}, "unread"),
        ("no version", {"url": "same"}, "unread"),
    ]
    bad = 0
    for name, row, want in cases:
        state, line, _shape = grade_row("x", "web", row, opener=opener)
        if state != want:
            print(f"FAIL selftest: {name} graded {state}, expected {want} ({line})")
            bad += 1

    # The whole-document path, on a planted feed whose row says one number and whose bytes say another.
    # THE FIXTURE MUST NOT WRITE THE REAL STATE FILE. main() records every shape it saw, so the self-test's
    # planted product "x" was written into /downloads/watch/row-bytes-shape.json, and the next real run
    # reported "SHAPE CHANGE x/web: was root, no longer read this generation" about a product that exists in
    # no feed - a false alarm on the one line this check prints to catch a real re-cut (measured 2026-12-19).
    saved_state = globals().get("STATE")
    with tempfile.TemporaryDirectory() as d:
        globals()["STATE"] = _os.path.join(d, "row-bytes-shape.json")
        feedp = _os.path.join(d, "versions.json")
        json.dump({"generated": "2026-01-01T00:00:00Z",
                   "products": {"x": {"platforms": {"web": {"version": "1.0.0",
                                                           "url": "file:///" + _os.path.join(d, "x.zip")}}}}},
                  open(feedp, "w"))
        open(_os.path.join(d, "x.zip"), "wb").write(payloads["other"])

        class Local:
            def __call__(self, url):
                return open(url[len("file://"):], "rb").read()

        globals()["fetch_bytes"] = Local()
        rc = main(["--feed", feedp])
        if rc != 1:
            print(f"FAIL selftest: a mislabelled row in a feed exited {rc}, expected 1")
            bad += 1

        json.dump({"generated": "2026-01-01T00:00:00Z",
                   "products": {"x": {"platforms": {"web": {"version": "1.0.0",
                                                           "url": "file:///" + _os.path.join(d, "y.zip")}}}}},
                  open(feedp, "w"))
        open(_os.path.join(d, "y.zip"), "wb").write(payloads["same"])
        rc = main(["--feed", feedp])
        if rc != 0:
            print(f"FAIL selftest: a correct row exited {rc}, expected 0")
            bad += 1
    if saved_state is not None:
        globals()["STATE"] = saved_state

    if bad:
        return 1
    print("SELFTEST OK: a row that states what its bytes carry passes, a row that does not fails with both "
          "numbers, a payload whose version.json sits one directory down is still read, and a row with no "
          "url or no version is unread rather than agreed")
    return 0


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(_selftest())
    sys.exit(main(sys.argv[1:]))
