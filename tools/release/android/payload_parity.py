#!/usr/bin/env python3
"""Does this APK carry the web build the site is serving right now?

A wrapper bundles a snapshot of its web app. Nothing in the build notices when that snapshot is a version
behind, so a phone can ship with screens the web fixed weeks ago - CORTEX 5.16.0 against a live build from
today, EON web 0.78 against 0.83, IDENT's console drawing with no data. This reads the marker out of the
APK and the same marker off the live site and fails when they differ.

Two shapes, both in use:
  build.txt   assets/build.txt with `build=`, `sha256=` and `bytes=` (IDENT writes it; the sha256 is the page's)
  meta        <meta name="build" content="X"> inside the bundled page (EON and the rest)

usage: payload_parity.py --apk FILE --site URL [--json]
exit: 0 in step, 1 behind or different, 2 could not tell
"""
import argparse
import hashlib
import json
import re
import sys
import urllib.request
import zipfile

META = re.compile(r'<meta\s+name="build"\s+content="([^"]+)"', re.I)


def read_bundle(path):
    """The marker the APK carries."""
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        if "assets/build.txt" in names:
            text = z.read("assets/build.txt").decode("utf-8", "replace")
            fields = dict(line.split("=", 1) for line in text.splitlines() if "=" in line)
            return {"kind": "build.txt", "build": fields.get("build"),
                    "sha256": fields.get("sha256"), "bytes": fields.get("bytes"),
                    "site": fields.get("site")}
        for name in names:
            if name.endswith(".html") and name.startswith("assets/"):
                body = z.read(name).decode("utf-8", "replace")
                m = META.search(body)
                if m:
                    return {"kind": "meta", "build": m.group(1), "file": name,
                            "sha256": hashlib.sha256(body.encode()).hexdigest()}
    return {"kind": None, "build": None}


def read_live(site):
    url = site.rstrip("/") + "/"
    req = urllib.request.Request(url, headers={"cache-control": "no-cache",
                                               "user-agent": "aethon-parity/1"})
    with urllib.request.urlopen(req, timeout=30) as r:
        body = r.read()
    text = body.decode("utf-8", "replace")
    m = META.search(text)
    return {"build": m.group(1) if m else None,
            "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body), "url": url}


def verdict(bundle, live):
    """(ok, reason). Pure, so the selftest can judge it without a network or an APK."""
    if not bundle.get("build") and not bundle.get("sha256"):
        return False, "the APK carries no build marker, so nothing can be compared"
    if not live.get("build") and not live.get("sha256"):
        return False, "the live site carries no build marker"
    if bundle.get("sha256") and live.get("sha256"):
        if bundle["sha256"] == live["sha256"]:
            return True, "the bundled page is the page the site serves (%s)" % bundle["sha256"][:16]
        return False, "the bundled page is not the page the site serves: apk %s, live %s" % (
            bundle["sha256"][:16], live["sha256"][:16])
    if bundle.get("build") == live.get("build"):
        return True, "both carry build %s" % bundle["build"]
    return False, "the APK carries build %s and the site serves %s" % (
        bundle.get("build"), live.get("build"))


def selftest():
    cases = [
        ("identical sha", {"sha256": "aa", "build": "x"}, {"sha256": "aa", "build": "x"}, True),
        ("behind sha", {"sha256": "aa", "build": "0.78"}, {"sha256": "bb", "build": "0.83"}, False),
        ("same build", {"build": "0.83"}, {"build": "0.83"}, True),
        ("behind build", {"build": "0.78"}, {"build": "0.83"}, False),
        ("no marker in apk", {"build": None}, {"build": "0.83"}, False),
        ("no marker live", {"build": "0.83"}, {"build": None}, False),
    ]
    bad = 0
    for name, bundle, live, want in cases:
        ok, why = verdict(bundle, live)
        good = ok == want
        bad += 0 if good else 1
        print("  %s %s - %s" % ("PASS" if good else "FAIL", name, why))
    print("all parity tests passed" if not bad else "%d parity test(s) failed" % bad)
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apk")
    ap.add_argument("--site")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    if not a.apk or not a.site:
        ap.error("--apk and --site are required unless --selftest")
    bundle = read_bundle(a.apk)
    live = read_live(a.site)
    ok, why = verdict(bundle, live)
    out = {"ok": ok, "reason": why, "bundle": bundle, "live": live}
    if a.json:
        print(json.dumps(out, indent=2))
    else:
        print("apk:  %s" % json.dumps({k: bundle.get(k) for k in ("kind", "build", "sha256")}))
        print("live: %s" % json.dumps({k: live.get(k) for k in ("build", "sha256")}))
        print(("PASS: " if ok else "FAIL: ") + why)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
