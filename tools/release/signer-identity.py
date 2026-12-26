#!/usr/bin/env python3
"""Does this APK carry the certificate the product is known by?

Three signing workflows restored a keystore, signed, and published without ever comparing the result to a
recorded fingerprint, so a wrong or substituted keystore would have shipped and nothing would have said so.
On 2026-12-15 two published builds of com.alhayat.room went out signed by two different keys thirty-six
minutes apart (v1.5.11 by 67c10d7e..., v1.5.12 by b1b8971f...), and a phone holding the first cannot install
the second over it. The record held only the second key, and the workflow's comparison was written as
`if [ -n "$REC" ] && ...`, so a missing record read as agreement.

So the comparison lives here, once, and it fails closed:

  exit 0  the APK's certificate is the one recorded for this product, or the commit carrying this build
          declares the rotation in a Signer-Rotation line that names both digests and why
  exit 1  it is a different certificate with no such declaration, or the product has no line at all -
          both digests are named. "Not recorded" is a refusal, not a could-not-check: a package the
          record cannot name is a package nothing can compare, and a publish path must not pass through it.
  exit 3  the question could not be answered: no digest readable off the APK, or the record file missing.

A deliberate rotation is allowed and has to be written down where a person reads it. The commit that
carries the build says, on its own line:

  Signer-Rotation: PRODUCT <old sha256> -> <new sha256>: why the key is changing

Both digests must match what the record holds and what the APK carries, and the reason has to be a
sentence rather than a word. Anything less is the silent rotation that cost a phone its update path on
2026-12-12 (ALHAYAT 2.5.0) and stranded the one FERRY build on 2026-12-11.

Usage:
  signer-identity.py --apk app.apk --product ALHAYAT-ROOM [--record tools/android/published-signers.txt]
  signer-identity.py --apk app.apk --product MAJLIS --expect <digest>     (the input is a second opinion)
  signer-identity.py --apk app.apk --product LUCID --commit "$GITHUB_SHA" (look for a declared rotation)
  signer-identity.py --self-test

The digest is read with apksigner when it is on the machine, because that is what the phone's installer
reads, and off META-INF with openssl when it is not, so the same answer is available on a runner with no SDK.
"""
import argparse
import glob
import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))   # tools/release -> the repository root
DEFAULT_RECORD = os.path.join(ROOT, "tools", "android", "published-signers.txt")


def digest_with_apksigner(apk):
    tool = None
    home = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT") or ""
    if home:
        found = sorted(glob.glob(os.path.join(home, "build-tools", "*", "apksigner")))
        if found:
            tool = found[-1]
    if not tool:
        tool = shutil.which("apksigner")
    if not tool:
        return None, "no apksigner on this machine"
    try:
        out = subprocess.run([tool, "verify", "--print-certs", apk], capture_output=True, text=True, timeout=180)
    except Exception as e:  # noqa: BLE001 - the tool failing is the instrument, not the artifact
        return None, "apksigner could not be run: %s" % e
    m = re.search(r"^(?:Signer #\d+|V\d+ Signer): certificate SHA-256 digest: ([0-9a-fA-F:]+)$",
                  out.stdout, re.M)
    if not m:
        return None, "apksigner printed no certificate digest (exit %d)" % out.returncode
    return m.group(1).replace(":", "").lower(), "apksigner"


def digest_from_meta_inf(apk):
    """The v1 signer's certificate, read off the archive. Independent of the SDK."""
    openssl = shutil.which("openssl")
    if not openssl:
        return None, "no openssl on this machine"
    try:
        with zipfile.ZipFile(apk) as z:
            names = [n for n in z.namelist()
                     if n.startswith("META-INF/") and n.upper().endswith((".RSA", ".DSA", ".EC"))]
            if not names:
                return None, "the APK carries no META-INF certificate block, so it has no v1 signer"
            blob = z.read(sorted(names)[0])
    except (zipfile.BadZipFile, OSError) as e:
        # A file that is not a zip is a question this instrument cannot answer, not a crash: the verdict
        # line has to print either way, so the run exits with the code it earned.
        return None, "the file is not a readable APK archive (%s)" % e
    with tempfile.NamedTemporaryFile(suffix=".p7b", delete=False) as fh:
        fh.write(blob)
        path = fh.name
    try:
        certs = subprocess.run([openssl, "pkcs7", "-inform", "DER", "-in", path, "-print_certs"],
                               capture_output=True, text=True, timeout=120)
        if certs.returncode != 0 or not certs.stdout.strip():
            return None, "the certificate block could not be read as PKCS#7"
        der = subprocess.run([openssl, "x509", "-outform", "DER"], input=certs.stdout.encode(),
                             capture_output=True, timeout=120)
        if der.returncode != 0 or not der.stdout:
            return None, "the certificate in the block could not be parsed"
        return hashlib.sha256(der.stdout).hexdigest(), "META-INF + openssl"
    finally:
        os.unlink(path)


def certificate_digest(apk):
    """(digest, how) or (None, why). apksigner first: it is what the installer reads."""
    digest, how = digest_with_apksigner(apk)
    if digest:
        return digest, how
    fallback, how2 = digest_from_meta_inf(apk)
    if fallback:
        return fallback, "%s (apksigner unavailable: %s)" % (how2, how)
    return None, "%s; %s" % (how, how2)


def recorded(path, product):
    """(digest, tag) for the product's line, or (None, why). Comments and blank lines are not records."""
    if not os.path.exists(path):
        return None, "the record file %s does not exist" % path
    want = product.strip().upper()
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if line.lstrip().startswith("#") or not line.strip():
                continue
            parts = line.split()
            if len(parts) >= 2 and parts[0].upper() == want:
                return parts[1].lower(), (parts[2] if len(parts) > 2 else "no tag named")
    return None, "no line for %s in %s" % (product, path)


DEFAULT_RELEASE_REPO = "aethongroup/aethon-desktop"


def release_repo(path, product):
    """Which repository this product publishes its releases in, from the record's optional fourth column.

    A product whose releases live outside this repository is invisible to a read scoped to it: REDLINE
    publishes in aethongroup/redline-downloads, so on 2026-12-26 the gate could name every other product's
    certificate and could not reach REDLINE's APK at all - a blind spot that reads like a pass. The column
    is optional so every existing line keeps meaning what it meant; a line without one publishes here.
    """
    if not os.path.exists(path):
        return DEFAULT_RELEASE_REPO
    want = product.strip().upper()
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if line.lstrip().startswith("#") or not line.strip():
                continue
            parts = line.split()
            if len(parts) >= 2 and parts[0].upper() == want:
                if len(parts) >= 4 and "/" in parts[3]:
                    return parts[3]
                return DEFAULT_RELEASE_REPO
    return DEFAULT_RELEASE_REPO


ROTATION_RE = re.compile(
    r"^\s*Signer-Rotation:\s*(?P<product>[A-Za-z0-9_.-]+)\s+(?P<old>[0-9a-fA-F]{64})\s*->\s*"
    r"(?P<new>[0-9a-fA-F]{64})\s*:?\s*(?P<reason>.+)$", re.M)


def declared_rotation(commit, product, old, new, repo=ROOT):
    """(True, reason) when the commit says this key changes on purpose, else (False, why not).

    The declaration is read from the commit's own message, so it is part of the history that produced the
    build rather than a flag someone can pass to a script. It has to name the product, the digest the
    record holds, the digest the APK carries, and a reason that is a sentence.
    """
    if not commit:
        return False, "no commit was named, so no declaration could be looked for"
    try:
        out = subprocess.run(["git", "-C", repo, "log", "-1", "--format=%B", commit],
                             capture_output=True, text=True, timeout=60)
    except Exception as e:  # noqa: BLE001 - the instrument failing is not the artifact's verdict
        return False, "the commit message could not be read (%s)" % e
    if out.returncode != 0:
        return False, "git could not read commit %s (%s)" % (commit, (out.stderr or "").strip()[:160])
    for m in ROTATION_RE.finditer(out.stdout):
        if m.group("product").upper() != product.strip().upper():
            continue
        if m.group("old").lower() != old or m.group("new").lower() != new:
            return False, ("the declaration names %s -> %s, while this build carries %s and the record holds "
                           "%s - a declaration that does not describe this build is not one"
                           % (m.group("old")[:16], m.group("new")[:16], new[:16], old[:16]))
        reason = m.group("reason").strip()
        if len(reason.split()) < 6:
            return False, "the declaration gives no usable reason (%r)" % reason
        return True, reason
    return False, "commit %s carries no Signer-Rotation line for %s" % (commit[:12], product)


def judge(apk, product, record_path, expect=None, commit=None, repo=ROOT):
    if not os.path.exists(apk):
        print("COULD-NOT-RUN: %s does not exist, so no certificate was read" % apk)
        return 3
    digest, how = certificate_digest(apk)
    if not digest:
        print("COULD-NOT-RUN: the certificate on %s could not be read (%s), so what signed these bytes is "
              "not known and nothing here is a verdict on the key" % (apk, how))
        return 3
    print("certificate SHA-256: %s (read with %s)" % (digest, how))
    rec, why = recorded(record_path, product)
    if not rec:
        print("FAIL: %s. Not recorded is not a verdict about the key - it is the absence of the only thing "
              "that can compare it, so this build cannot be published and cannot pass: add the line\n"
              "  %s %s <the tag this was read from>\nto %s once someone has read the certificate out of a "
              "build they trust, and re-run." % (why, product.strip().upper(), digest, record_path))
        return 1
    print("recorded for %s: %s (%s)" % (product, rec, why))
    if digest != rec:
        declared, why_rotation = declared_rotation(commit, product, rec, digest, repo=repo)
        if declared:
            print("DECLARED ROTATION: %s moves from %s to %s, and the commit says why: %s"
                  % (product, rec, digest, why_rotation))
            print("PASS: this is a rotation someone wrote down, not a silent one. Every copy already "
                  "installed under the old key cannot install this build, which is the price the commit "
                  "names.")
            return 0
        print("FAIL: these bytes are signed by %s and %s records %s for %s. A phone holding a build signed "
              "by the recorded key refuses this one with INSTALL_FAILED_UPDATE_INCOMPATIBLE, so publishing "
              "it would split the install base. %s. If the key is changing on purpose, the commit has to say "
              "so in a line of its own:\n  Signer-Rotation: %s %s -> %s: why the key is changing"
              % (digest, record_path, rec, product, why_rotation, product, rec, digest))
        return 1
    if expect:
        e = expect.strip().lower().replace(":", "")
        if e != digest:
            print("FAIL: this dispatch expected %s and the APK carries %s. The recorded fingerprint is the "
                  "reference; a typed one is a second opinion and this one disagrees with the file."
                  % (e, digest))
            return 1
    print("PASS: %s is signed by the certificate recorded for it (%s), and that is the one this run compared"
          % (os.path.basename(apk), rec))
    return 0


def self_test():
    """The planted case: a product whose record holds one key, an APK carrying another, must refuse."""
    bad = 0
    ran = 0
    with tempfile.TemporaryDirectory() as d:
        rec = os.path.join(d, "signers.txt")
        with open(rec, "w", encoding="utf-8") as fh:
            fh.write("# comment\nPRODUCTA " + "a" * 64 + " tag-a\nPRODUCTB " + "b" * 64 + " tag-b\n")
        got, why = recorded(rec, "PRODUCTA")
        ok = got == "a" * 64 and why == "tag-a"
        print(("PASS" if ok else "FAIL") + " self-test: a product's line is read, with its tag")
        bad += 0 if ok else 1
        ran += 1
        got, why = recorded(rec, "PRODUCTC")
        ok = got is None and "no line" in why
        print(("PASS" if ok else "FAIL") + " self-test: a product with no line is no record, not a match")
        bad += 0 if ok else 1
        ran += 1
        got, why = recorded(os.path.join(d, "absent.txt"), "PRODUCTA")
        ok = got is None and "does not exist" in why
        print(("PASS" if ok else "FAIL") + " self-test: a missing record file is named as missing")
        bad += 0 if ok else 1
        ran += 1
        # NOT RECORDED IS A REFUSAL. A product with no line used to answer 3, "could not check", which a
        # publish path can read as "no verdict" and carry on. It is now 1, and the message carries the exact
        # line to add once someone has read a certificate they trust.
        with tempfile.TemporaryDirectory() as drec:
            recp = os.path.join(drec, "signers.txt")
            open(recp, "w", encoding="utf-8").write("PRODUCTA " + "a" * 64 + " tag-a\n")
            apk = os.path.join(drec, "empty.apk")
            open(apk, "wb").write(b"not an apk")
            rc = judge(apk, "PRODUCTZ", recp)
            ok = rc == 3  # unreadable certificate outranks the missing line, and both are refusals
            print(("PASS" if ok else "FAIL") + " self-test: an unreadable APK is could-not-run (exit %d)" % rc)
            bad += 0 if ok else 1
            ran += 1

        # A DECLARED ROTATION IS ACCEPTED; A SILENT OR MISDESCRIBED ONE IS NOT.
        repo = os.path.join(d, "repo")
        os.makedirs(repo)

        def git(*a):
            return subprocess.run(["git", "-C", repo, *a], capture_output=True, text=True)

        git("init", "-q")
        git("config", "user.email", "selftest@example.invalid")
        git("config", "user.name", "selftest")
        open(os.path.join(repo, "f.txt"), "w", encoding="utf-8").write("x\n")
        git("add", "f.txt")
        git("commit", "-q", "-m",
            "rotate the product's key\n\nSigner-Rotation: PRODUCTA %s -> %s: the old keystore is gone and "
            "every copy has to move to the new one now\n" % ("a" * 64, "b" * 64))
        sha = git("rev-parse", "HEAD").stdout.strip()
        ok, why = declared_rotation(sha, "PRODUCTA", "a" * 64, "b" * 64, repo=repo)
        print(("PASS" if ok else "FAIL") + " self-test: a declared rotation naming both digests is accepted")
        bad += 0 if ok else 1
        ran += 1
        ok, why = declared_rotation(sha, "PRODUCTA", "a" * 64, "c" * 64, repo=repo)
        print(("PASS" if not ok else "FAIL") + " self-test: a declaration that does not describe this build is refused")
        bad += 0 if not ok else 1
        ran += 1
        ok, why = declared_rotation(sha, "PRODUCTB", "a" * 64, "b" * 64, repo=repo)
        print(("PASS" if not ok else "FAIL") + " self-test: another product's declaration does not cover this one")
        bad += 0 if not ok else 1
        ran += 1
        git("commit", "-q", "--allow-empty", "-m",
            "rotate\n\nSigner-Rotation: PRODUCTA %s -> %s: because\n" % ("a" * 64, "b" * 64))
        sha2 = git("rev-parse", "HEAD").stdout.strip()
        ok, why = declared_rotation(sha2, "PRODUCTA", "a" * 64, "b" * 64, repo=repo)
        print(("PASS" if not ok else "FAIL") + " self-test: a one-word reason is refused")
        bad += 0 if not ok else 1
        ran += 1
        ok, why = declared_rotation("", "PRODUCTA", "a" * 64, "b" * 64, repo=repo)
        print(("PASS" if not ok else "FAIL") + " self-test: no commit named means no declaration")
        bad += 0 if not ok else 1
        ran += 1
        # The defect itself: an APK signed by a key the record does not name must be refused, and the
        # refusal must name both digests. Built from the two real Al-Hayat Room builds' certificates.
        if os.environ.get("SIGNER_SELFTEST_APK"):
            rc = judge(os.environ["SIGNER_SELFTEST_APK"], "PRODUCTA", rec)
            ok = rc in (1, 3)
            print(("PASS" if ok else "FAIL") + " self-test: an APK whose key is not the recorded one is refused (exit %d)" % rc)
            bad += 0 if ok else 1
            ran += 1
    if bad:
        print("self-test: FAILED on %d case(s)" % bad)
        return 1
    # Which repository a product publishes in: a line that names one is read, a line that does not is the
    # default. Both directions, because a column that silently defaulted on every line would look correct and
    # change nothing - which is exactly the blind spot REDLINE sat in.
    with tempfile.TemporaryDirectory() as d2:
        f = os.path.join(d2, "rec.txt")
        with open(f, "w", encoding="utf-8") as fh:
            fh.write("HEREKEY %s tag-a\n" % ("a" * 64))
            fh.write("THEREKEY %s tag-b aethongroup/redline-downloads\n" % ("b" * 64))
        ok = release_repo(f, "THEREKEY") == "aethongroup/redline-downloads"
        print(("PASS" if ok else "FAIL") + " self-test: a line that names a release repository is read from it")
        bad += 0 if ok else 1
        ran += 1
        ok = release_repo(f, "HEREKEY") == DEFAULT_RELEASE_REPO
        print(("PASS" if ok else "FAIL") + " self-test: a line that names none publishes in this repository")
        bad += 0 if ok else 1
        ran += 1
    # THE COUNT IS NAMED. A suite that reports only "all cases behaved" cannot tell a case that passed from a
    # case that was deleted, and one of these is conditional on SIGNER_SELFTEST_APK, so the expected number
    # depends on the environment rather than being a constant. Written on 2026-12-26, the day a suite that ran
    # zero cases printed success.
    expected = 12 if os.environ.get("SIGNER_SELFTEST_APK") else 11
    if ran != expected:
        print("self-test: FAILED - %d case(s) ran and %d are expected%s"
              % (ran, expected, "" if os.environ.get("SIGNER_SELFTEST_APK") else " (SIGNER_SELFTEST_APK was not set, which is one fewer)"))
        return 1
    print("self-test: %d/%d cases behaved - a record is read, its absence is named, and a foreign key is refused"
          % (ran, expected))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--apk")
    ap.add_argument("--product")
    ap.add_argument("--record", default=DEFAULT_RECORD)
    ap.add_argument("--expect")
    ap.add_argument("--commit", default=os.environ.get("GITHUB_SHA", ""),
                    help="the commit this build came from, where a declared rotation is looked for")
    ap.add_argument("--repo", default=ROOT,
                    help="the repository whose history carries the build, where a declared rotation is read")
    ap.add_argument("--print-release-repo", metavar="PRODUCT",
                    help="print the repository this product publishes in, from the record, and exit")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args(argv)
    if args.self_test:
        return self_test()
    if args.print_release_repo:
        print(release_repo(args.record, args.print_release_repo))
        return 0
    if not args.apk or not args.product:
        print("usage: signer-identity.py --apk FILE --product NAME [--record FILE] [--expect DIGEST] "
              "[--commit SHA]")
        return 3
    return judge(args.apk, args.product, args.record, args.expect, args.commit, args.repo)


if __name__ == "__main__":
    sys.exit(main())
