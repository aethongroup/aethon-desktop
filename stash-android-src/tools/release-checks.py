#!/usr/bin/env python3
"""Static release-safety checks over the STASH tree. Runs before a build and in CI.

Nothing here builds anything. It reads the manifest, the build script and the tree and answers
questions that a green build cannot answer, because a build does not check its own premises:

  * the package name is still com.aethon.stash, so an update still installs over the app on
    people's phones;
  * the source manifest is not debuggable, and neither is the shipped permission set missing the
    permission the status saver depends on;
  * the keystore passphrase cannot reach a process argument list, a log or the tree;
  * the build still refuses to run without a version, a keystore and a guard on the directory it
    deletes;
  * no keystore, APK or key material is sitting in the tree, and the build's own output directory
    is ignored by git;
  * the tree names no path from the machine this project used to be built on.

Every check prints PASS or FAIL with the reason. Exit 1 if any FAIL.

Usage: release-checks.py [--root DIR] [--quiet]
"""
import argparse
import os
import re
import sys

PKG = "com.aethon.stash"
SHIPPING_CERT = "6d1a0123f59c6dd0b1e7075ce2269e92b830992e04ec5a7aafe9131b0221d1fb"


def read(path):
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        return f.read()


def attr(manifest, tag_pattern, attr_name):
    """The value of an attribute inside the first tag matching tag_pattern, or None."""
    m = re.search(tag_pattern, manifest, re.S)
    if not m:
        return None
    tag = m.group(0)
    a = re.search(r'android:%s="([^"]*)"' % attr_name, tag)
    return a.group(1) if a else None


def check_manifest(root):
    path = os.path.join(root, "app", "AndroidManifest.xml")
    if not os.path.isfile(path):
        return [("manifest exists", "no app/AndroidManifest.xml at %s" % root)]
    m = read(path)
    out = []

    def one(name, ok, why):
        out.append((name, None if ok else why))

    pkg = re.search(r'package="([^"]+)"', m)
    one("package name is %s" % PKG, pkg is not None and pkg.group(1) == PKG,
        "the manifest declares package '%s'; a different package name breaks every installed copy"
        % (pkg.group(1) if pkg else "none"))
    one("minSdkVersion is 26", attr(m, r"<uses-sdk[^>]*>", "minSdkVersion") == "26",
        "minSdkVersion is %s, not 26" % attr(m, r"<uses-sdk[^>]*>", "minSdkVersion"))
    one("targetSdkVersion is 34", attr(m, r"<uses-sdk[^>]*>", "targetSdkVersion") == "34",
        "targetSdkVersion is %s, not 34" % attr(m, r"<uses-sdk[^>]*>", "targetSdkVersion"))
    one("the source manifest is not debuggable", "android:debuggable" not in m,
        "app/AndroidManifest.xml carries android:debuggable: a shipping build made from it would be attachable")
    one('allowBackup is "false"', attr(m, r"<application[^>]*>", "allowBackup") == "false",
        "allowBackup is %s: app-private data would be copied off the phone" % attr(m, r"<application[^>]*>", "allowBackup"))
    one("cleartext traffic is off", attr(m, r"<application[^>]*>", "usesCleartextTraffic") == "false",
        "usesCleartextTraffic is %s" % attr(m, r"<application[^>]*>", "usesCleartextTraffic"))
    one("MANAGE_EXTERNAL_STORAGE is present (AppGallery/direct-install decision)",
        "MANAGE_EXTERNAL_STORAGE" in m,
        "MANAGE_EXTERNAL_STORAGE is missing: the WhatsApp status saver reads another app's folder")
    one("the file provider is not exported and grants per-URI permission",
        attr(m, r"<provider[^>]*>", "exported") == "false" and attr(m, r"<provider[^>]*>", "grantUriPermissions") == "true",
        "the provider is exported=%s grantUriPermissions=%s"
        % (attr(m, r"<provider[^>]*>", "exported"), attr(m, r"<provider[^>]*>", "grantUriPermissions")))
    for tag, name in ((r"<activity[^>]*\.MainActivity[^>]*>", ".MainActivity"),
                      (r"<activity[^>]*\.PlayerActivity[^>]*>", ".PlayerActivity"),
                      (r"<service[^>]*\.DownloadService[^>]*>", ".DownloadService"),
                      (r"<service[^>]*\.AudioService[^>]*>", ".AudioService"),
                      (r"<receiver[^>]*\.AfterUpdateReceiver[^>]*>", ".AfterUpdateReceiver")):
        want = "true" if name == ".MainActivity" else "false"
        one("%s is exported=%s" % (name, want), attr(m, tag, "exported") == want,
            "%s is exported=%s, expected %s" % (name, attr(m, tag, "exported"), want))
    for perm in ("INTERNET", "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_DATA_SYNC",
                 "FOREGROUND_SERVICE_MEDIA_PLAYBACK", "POST_NOTIFICATIONS", "REQUEST_INSTALL_PACKAGES"):
        one("permission %s is declared" % perm, 'android:name="android.permission.%s"' % perm in m,
            "permission %s is not declared" % perm)
    return out


def check_build_script(root):
    path = os.path.join(root, "build.sh")
    if not os.path.isfile(path):
        return [("build.sh exists", "no build.sh at %s" % root)]
    b = read(path)
    out = []

    def one(name, ok, why):
        out.append((name, None if ok else why))

    one("build.sh stops on the first error", "set -euo pipefail" in b, "build.sh does not set -euo pipefail")
    one("the passphrase never reaches a process argument list",
        "pass:$" not in b and "--ks-pass env:STASH_KS_PASS" in b and "--key-pass env:STASH_KS_PASS" in b,
        "apksigner is handed the passphrase as 'pass:$...' (visible in ps) or not handed it through env:")
    one("VNAME cannot default", "${VNAME:?" in b or "${VNAME:-}" in b, "VNAME is not a required input")
    one("VCODE cannot default", "${VCODE:-}" in b, "VCODE is not a required input")
    one("KS cannot default", "${KS:-}" in b, "KS is not a required input")
    one("the output directory is guarded before it is deleted",
        'tools/build-inputs.py" check' in b, "build.sh deletes OUT without calling tools/build-inputs.py first")
    one("the gate is told which ABIs this build packed",
        'export GATE_ABIS="$PACKED_ABIS"' in b,
        "GATE_ABIS is not exported from PACKED_ABIS: the gate would check ABIs this build did not pack")
    one("dex is built for the manifest's own minSdk",
        "--min-api $MINSDK" in b and "MINSDK=" in b,
        "d8 --min-api is a constant, not the manifest's minSdkVersion")
    one("the shipping certificate is the recorded one",
        SHIPPING_CERT in b,
        "build.sh no longer pins the shipping certificate %s" % SHIPPING_CERT)
    one("the built APK's package name is asserted from the artifact",
        "GOTPKG" in b and PKG in b,
        "build.sh does not read the package name back out of the signed APK")
    one("dependency bytes are pinned", "deps.sha256" in b,
        "build.sh does not verify the engine jars against deps.sha256")
    one("the build states the commit it was built from",
        "STASH_COMMIT" in b, "build.sh has no way to be told its commit when the tree has no .git")
    return out


def check_tree(root):
    out = []

    def one(name, ok, why):
        out.append((name, None if ok else why))

    bad_secret, bad_apk, stale = [], [], []
    # This checker and its own fixtures talk about the patterns they look for, so they are not evidence
    # of the thing they look for. They are the only files excluded, by exact path.
    exempt = {os.path.join(root, "tools", "release-checks.py"),
              os.path.join(root, "tests", "release-checks-selftest.py")}
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in (".git", "out", "build")]
        for fn in filenames:
            p = os.path.join(dirpath, fn)
            rel = os.path.relpath(p, root)
            if p in exempt:
                continue
            low = fn.lower()
            if low.endswith((".jks", ".keystore", ".p12", ".bks", ".pepk", ".pk8", ".pem")):
                bad_secret.append(rel)
            if low.endswith((".apk", ".aab")):
                bad_apk.append(rel)
            if low.endswith((".java", ".sh", ".py", ".properties", ".xml")) and os.path.getsize(p) < 2_000_000:
                t = read(p)
                if re.search(r"-----BEGIN [A-Z ]*PRIVATE KEY-----", t) or "storePassword" in t:
                    bad_secret.append(rel)
                if re.search(r"\$HOME/mavix|/home/[a-z]+/mavix", t):
                    stale.append(rel)
    one("no keystore or key material in the tree", not bad_secret,
        "key material in the tree: %s" % ", ".join(sorted(set(bad_secret))))
    one("no APK or AAB in the tree", not bad_apk, "built packages in the tree: %s" % ", ".join(sorted(set(bad_apk))))
    one("no path from the machine this project used to be built on", not stale,
        "stale absolute paths in: %s" % ", ".join(sorted(set(stale))))
    gi = os.path.join(root, ".gitignore")
    g = read(gi) if os.path.isfile(gi) else ""
    one("the build output directory is ignored by git", "out/" in g, ".gitignore does not list out/")
    one("the generated payload stamp is ignored by git", "app/assets/version.json" in g,
        ".gitignore does not list app/assets/version.json")
    return out


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args(argv)
    results = check_manifest(a.root) + check_build_script(a.root) + check_tree(a.root)
    fails = [(n, w) for n, w in results if w]
    for n, w in results:
        if w:
            print("FAIL %s: %s" % (n, w))
        elif not a.quiet:
            print("PASS %s" % n)
    print("RESULT %d checks, %d failed" % (len(results), len(fails)))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
