#!/usr/bin/env python3
"""Does the file list the repository commits describe the bytes its site actually serves?

Why this exists. The build id deliberately does not cover manifest-files.json or the i18n packs: they are
derived files, and an id that moved whenever a derivation changed would be an id nobody could use. The cost of
that exclusion is that a deploy can change what a site serves while its build id stays the same, and nothing in
the fleet says so. That happened on 2026-12-22: tools/i18n/pack_source.mjs started emitting packs into the
namespace read out of the app's loader, all 104 CORTEX packs changed bytes, the committed manifest was left
stale, and the only reason anyone found out was that CORTEX is the one product that commits its manifest.

So this compares the two fingerprints a manifest carries and refuses to be quiet about a difference. Both
numbers are printed, because "the site is stale" without both numbers sends the reader to the wrong place.

Exit 0 every committed manifest describes the bytes its site serves; 1 at least one does not; 3 nothing could
be measured (no site answered, or a manifest could not be attributed to a product).

usage:
  manifest-vs-served.py                 # every committed manifest, against its own site
  manifest-vs-served.py --self-test     # prove the three answers on fixtures, no network
"""
import json
import os
import subprocess
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PRODUCTS = os.path.join(HERE, "products.json")


def products_by_stamp_dir():
    """product -> (site, the directory its manifest is written into), from the one declaration file."""
    data = json.load(open(PRODUCTS, encoding="utf-8"))
    out = {}
    for name, body in data.items():
        if not isinstance(body, dict):
            continue
        site = body.get("site")
        stamp = ((body.get("bump") or {}).get("stamp") or "").rstrip("/")
        if site and stamp:
            out[stamp] = (name, site)
    return out


def committed_manifests():
    out = subprocess.run(["git", "ls-files", "*manifest-files.json"], capture_output=True, text=True)
    if out.returncode != 0:
        return None
    return [p for p in out.stdout.split("\n") if p.strip()]


def fetch(url, served_file=None):
    if served_file:
        return json.load(open(served_file, encoding="utf-8"))
    # Cloudflare answers 403 to a bare urllib user agent while the page is fine, so the request says what it
    # is and the curl path is the fallback rather than a second implementation of the comparison.
    req = urllib.request.Request(url, headers={"User-Agent": "aethon-desktop-manifest-check/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.load(r)
    except Exception:
        out = subprocess.run(["curl", "-sS", "-m", "20", "-H",
                              "User-Agent: aethon-desktop-manifest-check/1.0", url],
                             capture_output=True, text=True)
        if out.returncode != 0 or not out.stdout.strip():
            raise RuntimeError(f"neither urllib nor curl could read {url}: {out.stderr.strip()[:200]}")
        return json.loads(out.stdout)


def compare(repo_manifest, served, product, site):
    """-> (verdict, line). verdict is 'pass', 'fail' or 'cant'."""
    repo_fp = repo_manifest.get("fingerprint") or ""
    served_fp = served.get("fingerprint") or ""
    repo_build = repo_manifest.get("build") or ""
    served_build = served.get("build") or ""
    if not repo_fp:
        return "cant", f"COULD-NOT-RUN: {product}: the committed manifest names no fingerprint, so what it describes was not measured"
    if not served_fp:
        return "cant", f"COULD-NOT-RUN: {product}: {site}/manifest-files.json names no fingerprint, so what the site serves was not measured"
    if repo_fp == served_fp:
        return "pass", f"ok {product}: repository and {site} describe the same bytes (fingerprint {repo_fp}, build {repo_build})"
    return "fail", (
        f"FAIL {product}: the site serves bytes the repository does not describe.\n"
        f"  repository manifest: fingerprint {repo_fp}, build {repo_build}\n"
        f"  {site} serves:      fingerprint {served_fp}, build {served_build}\n"
        f"  A build id cannot tell you which is which - manifest-files.json and the packs it lists are excluded\n"
        f"  from it as derived files - so this is the only place the two are compared. Either the site has not\n"
        f"  deployed the committed tree yet, or the committed manifest is stale against the generator that\n"
        f"  writes it. Regenerate it with the product's own writer, or deploy; do not edit hashes by hand."
    )


def self_test():
    import tempfile
    d = tempfile.mkdtemp()
    bad = 0

    def case(name, repo, served, want):
        nonlocal bad
        path = os.path.join(d, "served.json")
        json.dump(served, open(path, "w", encoding="utf-8"))
        try:
            got = fetch("http://unused", path)
            verdict, line = compare(repo, got, "cortex", "https://example.test")
        except Exception as e:  # noqa: BLE001
            verdict, line = "cant", f"COULD-NOT-RUN: {e}"
        ok = verdict == want
        if ok and want == "fail":
            ok = "repository manifest: fingerprint 1111" in line and "fingerprint 2222" in line
        print(("PASS: " if ok else "FAIL: ") + name + ("" if ok else f" -> {verdict}: {line}"))
        if not ok:
            bad += 1

    case("the same fingerprint on both sides passes",
         {"fingerprint": "aaaa", "build": "v1"}, {"fingerprint": "aaaa", "build": "v1"}, "pass")
    case("a different fingerprint fails and names both numbers",
         {"fingerprint": "1111", "build": "v8bb3cc8"}, {"fingerprint": "2222", "build": "v8bb3cc8"}, "fail")
    case("a site that names no fingerprint is could-not-run, not a pass",
         {"fingerprint": "aaaa", "build": "v1"}, {"build": "v1"}, "cant")
    case("a committed manifest with no fingerprint is could-not-run",
         {"build": "v1"}, {"fingerprint": "aaaa", "build": "v1"}, "cant")
    if bad:
        print(f"manifest-vs-served self-test: FAILED ({bad} case(s))")
        return 1
    print("manifest-vs-served self-test: 4 passed")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    served_file = None
    if "--served-file" in argv:
        served_file = argv[argv.index("--served-file") + 1]
    manifests = committed_manifests()
    if manifests is None:
        print("COULD-NOT-RUN: git ls-files failed, so which manifests the repository commits was not measured")
        return 3
    if not manifests:
        print("no product commits a manifest-files.json, so there is nothing here to compare")
        return 0
    by_stamp = products_by_stamp_dir()
    fails = cants = 0
    for path in manifests:
        directory = os.path.dirname(path)
        entry = by_stamp.get(directory)
        if not entry:
            print(f"COULD-NOT-RUN: {path} is committed and no product in products.json declares {directory} as "
                  f"its stamp directory, so which site should describe it is not stated")
            cants += 1
            continue
        product, site = entry
        repo_manifest = json.load(open(path, encoding="utf-8"))
        try:
            served = fetch(site.rstrip("/") + "/manifest-files.json", served_file)
        except Exception as e:  # noqa: BLE001
            print(f"COULD-NOT-RUN: {product}: {site}/manifest-files.json did not answer ({e}), so what it serves was not measured")
            cants += 1
            continue
        verdict, line = compare(repo_manifest, served, product, site)
        print(line)
        fails += verdict == "fail"
        cants += verdict == "cant"
    if fails:
        print(f"FAIL: {fails} committed manifest(s) do not describe the bytes their site serves")
        return 1
    if cants:
        print(f"COULD-NOT-RUN: {cants} manifest(s) could not be compared")
        return 3
    print(f"every committed manifest describes the bytes its site serves ({len(manifests)} checked)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
