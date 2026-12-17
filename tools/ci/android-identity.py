#!/usr/bin/env python3
"""Which Android legs state what their package is, and which say nothing.

The hub shipped an anonymous APK on 2026-12-17 - no version.json, no build meta, nothing but the file
name - while LUCID, EON, NUR, PRISM and both AL-HAYAT lanes each read assets/build-identity.json back out
of the package and exit 1 when it is missing. Five legs guarded, one not, and the unguarded one is the
one that shipped. A family of six where five carry a check is a family nobody enumerated: the check was
a convention, and a new leg is written without a convention.

So this classifies every leg, and tools/ci/lint-android-identity.py refuses a leg that appears without
one. A step counts only when it both reads the document AND can fail: a step that prints the identity
and carries on is the same silence with more output, which is the difference between wired and wired to
fail that the hub leg turned out to be on the wrong side of.
"""
import glob
import os
import sys

try:
    import yaml
except ImportError:  # pragma: no cover - the CI image has it, and the lint fails loudly without it
    yaml = None

BUILD = ("assemblerelease", "assembledebug", "bundlerelease", "flutter build apk", "gradlew")
# Two ways a leg names the document: the literal path, or the declaration in tools/release/products.json
# that tools/release/verify-release-exact.sh reads (NUR reads it that way, so the check and the provenance
# verifier cannot drift). Either counts, as long as the same step can fail.
# What a leg may name the document by: the fleet's own file, the declaration in tools/release/products.json
# that the provenance verifier reads, the tool that writes and checks one (tools/release/package-identity.py),
# or a product's own pair of files that carry the same facts (IDENT ships assets/version.json and
# assets/build.txt). All four are guards; only the spelling differs.
DOC = ("build-identity", "products.json", "package-identity", "version.json", "build.txt")
# And it has to read the package itself, not the directory it was built from: a file in a tree is not a file
# in an APK, which is the sentence IDENT's own step carries above its check.
READS_APK = ("unzip", "package-identity")
# A workflow publishes when any of its jobs creates or fills a release. Identity is about what ships: a
# device-test or capture lane that builds an APK and throws it away is not a publisher, and demanding a
# document from it would be noise that gets the lint switched off.
RELEASE = ("gh release create", "gh release upload", "action-gh-release", "upload-release-asset")
FAILS = ("exit 1", "|| {", "raise systemexit", "throw new error", "fail:", "raise ")


def _steps(job):
    steps = job.get("steps") or []
    return [s for s in steps if isinstance(s, dict)]


def _run(step):
    return str(step.get("run") or "")


def _uploads_apk(job):
    # The most reliable signal that a job is an Android leg: it hands an .apk to the release. A leg that
    # builds through a composite action or a checked-in script has no gradle line to grep, and missing a
    # leg is the failure this lint exists to prevent, so the artifact is what it looks at first.
    for s in _steps(job):
        with_ = s.get("with") or {}
        if isinstance(with_, dict) and ".apk" in str(with_.get("path") or "").lower():
            return True
    return False


def _builds_apk(job):
    text = " ".join(_run(s).lower() for s in _steps(job))
    return any(b in text for b in BUILD) or _uploads_apk(job)


def _states_identity(job):
    for s in _steps(job):
        run = _run(s).lower()
        if any(d in run for d in DOC) and any(r in run for r in READS_APK) and any(f in run for f in FAILS):
            return True
    return False


def check_workflow(path):
    """[(workflow, job, verdict)] where verdict is IDENTITY, NO-IDENTITY, or None for a job that is not a leg."""
    if yaml is None:
        raise RuntimeError("PyYAML is not installed, so no workflow can be read")
    with open(path, encoding="utf-8") as fh:
        doc = yaml.safe_load(fh)
    rows = []
    if not isinstance(doc, dict):
        return rows
    name = os.path.basename(path)
    whole = " ".join(_run(s).lower() for job in (doc.get("jobs") or {}).values()
                     if isinstance(job, dict) for s in _steps(job))
    if not any(r in whole for r in RELEASE):
        return rows
    for job_name, job in (doc.get("jobs") or {}).items():
        if not isinstance(job, dict) or not _builds_apk(job):
            continue
        rows.append((name, job_name, "IDENTITY" if _states_identity(job) else "NO-IDENTITY"))
    return rows


PLANTED = {
    "with-check": """
jobs:
  android:
    steps:
      - run: ./gradlew :app:assembleRelease
      - run: 'unzip -p "$APK" assets/build-identity.json > /tmp/i.json || { echo FAIL-none; exit 1; }'
      - run: gh release upload v1 dist/*.apk
""",
    "without-check": """
jobs:
  android:
    steps:
      - run: ./gradlew :app:assembleRelease
      - run: ls -la dist
      - run: gh release upload v1 dist/*.apk
""",
    "prints-but-cannot-fail": """
jobs:
  android:
    steps:
      - run: ./gradlew :app:assembleRelease
      - run: 'unzip -p "$APK" assets/build-identity.json | head -3'
      - run: gh release upload v1 dist/*.apk
""",
    "not-a-leg": """
jobs:
  docs:
    steps:
      - run: echo hello
""",
    "reads-the-declaration": """
jobs:
  android:
    steps:
      - run: ./gradlew :app:assembleRelease
      - run: |
          ID_PATH=$(jq -r '.identity["x-android"]' tools/release/products.json)
          unzip -p "$APK" "$ID_PATH" > /tmp/i.json || { echo "FAIL: none"; exit 1; }
      - run: gh release upload v1 dist/*.apk
""",
    "products-own-pair": """
jobs:
  android:
    steps:
      - run: ./gradlew :app:assembleRelease
      - run: |
          unzip -p "$APK" assets/version.json > /tmp/v.json || { echo "FAIL: none"; exit 1; }
      - run: gh release upload v1 dist/*.apk
""",
    "identity-tool": """
jobs:
  android:
    steps:
      - run: ./gradlew :app:assembleRelease
      - run: python3 tools/release/package-identity.py check --apk "$APK" --badging /tmp/b.txt || exit 1
      - run: gh release upload v1 dist/*.apk
""",
    "test-lane-not-a-publisher": """
jobs:
  device:
    steps:
      - run: ./gradlew :app:assembleDebug
      - uses: actions/upload-artifact@v4
        with:
          path: app/build/outputs/apk/debug/*.apk
""",
}
EXPECTED = {"with-check": ["IDENTITY"], "without-check": ["NO-IDENTITY"],
            "prints-but-cannot-fail": ["NO-IDENTITY"], "not-a-leg": [],
            "reads-the-declaration": ["IDENTITY"], "products-own-pair": ["IDENTITY"],
            "identity-tool": ["IDENTITY"], "test-lane-not-a-publisher": []}


def self_test():
    import tempfile
    bad = 0
    for name, body in PLANTED.items():
        with tempfile.NamedTemporaryFile("w", suffix=".yml", delete=False) as fh:
            fh.write(body)
            tmp = fh.name
        try:
            got = [v for _, _, v in check_workflow(tmp)]
        finally:
            os.unlink(tmp)
        ok = got == EXPECTED[name]
        print(("  ok    " if ok else "  FAIL  ") + f"{name}: {got}")
        bad += 0 if ok else 1
    if bad:
        print(f"FAIL: {bad} planted case(s) came out wrong")
        return 1
    print(f"PASS: {len(PLANTED)} planted cases classify as they should")
    return 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    for path in sorted(glob.glob(os.path.join(root, ".github/workflows/*.yml"))):
        for wf, job, verdict in check_workflow(path):
            print(f"{verdict:12s} {wf}:{job}")
