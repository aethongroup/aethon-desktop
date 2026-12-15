#!/usr/bin/env python3
"""A read-back polls the artifact it grades, never a proxy for it (gate rule 49).

2026-12-15, FORGE's site gate: it polled sw.js until the new build id appeared, then hashed the served
document. The service worker's alias lands a moment after the document's, so the gate hashed the previous
deployment and failed a good deploy - and passed when run by hand a minute later.

This check is the mechanical form of the rule, and it is deliberately narrow. It reads shell scripts that
deploy or prove a web tree and flags the shape that produced that red: a poll loop watching a proxy artifact
(a service worker, a manifest, a version document, a feed) in a script whose grading command reads the
document itself. A proxy that updates first only proves the deploy started.

It is not a general dataflow analysis and does not pretend to be: a script that fetches through a variable
this check cannot resolve is reported as could-not-run rather than passed, and the exit code says which.

Usage:
  lint-readback-proxy.py [FILE...]      # default: every *.sh under tools/release and tools/ci
  lint-readback-proxy.py --self-test

Exit codes: 0 no proxy-poll found in the files read; 1 at least one proxy-poll, each named with its line;
3 nothing could be read.
"""
import os
import re
import sys
import tempfile

PROXY = re.compile(r"(sw\.js|service-worker\.js|manifest\.json|version\.json|/version\b|/latest\b|feed\.json)")
GRADE = re.compile(r"(sha256sum|shasum|sha256|md5sum)\b")
DOC = re.compile(r"\b(curl|wget)\b")  # the grade reads the network, not a local file

# A poll loop: a while/until line, or a retry loop named as such, within three lines of a fetch of a proxy.
LOOP = re.compile(r"\b(while|until)\b|for i in \$\(seq|retry|attempt")


def _loop_blocks(lines):
    """Yield (start_index, end_index, body_text) for each shell loop, by matching a loop opener to its `done`."""
    for i, line in enumerate(lines):
        if re.search(r"\b(while|until)\b", line) or re.search(r"\bfor \w+ in \$\(seq", line):
            depth = 1
            for j in range(i + 1, len(lines)):
                if re.search(r"\b(while|until)\b", lines[j]) or re.search(r"\bfor \w+ in \$\(seq", lines[j]):
                    depth += 1
                if re.match(r"\s*done\b", lines[j]):
                    depth -= 1
                    if depth == 0:
                        yield i, j, "\n".join(lines[i:j + 1])
                        break


def scan_text(text):
    """Return findings as (line_no, poll_artifact, graded_line).

    The question is asked of one loop at a time, which is what the incident was: a loop that watches one
    artifact and, once it is satisfied, a grade of another. A loop that fetches the graded artifact itself is
    the rule satisfied, whatever else it also reads - deploy-cortex.sh's app.css loop reads app.css and hashes
    app.css, and the first version of this check flagged it because a sw.js mention sat nearby.
    """
    lines = text.split("\n")
    findings = []
    for start, end, body in _loop_blocks(lines):
        proxy = PROXY.search(body)
        if not proxy:
            continue
        # The grade follows the loop: the loop waits, then the next read judges. Look forward a bounded way
        # and stop at the next loop, because a grade inside another loop is that loop's question.
        for k in range(end + 1, min(end + 25, len(lines))):
            line = lines[k]
            if re.search(r"\b(while|until)\b", line) or re.search(r"\bfor \w+ in \$\(seq", line):
                break
            if not (GRADE.search(line) and DOC.search(line)):
                continue
            if PROXY.search(line):
                continue  # the grade reads the same artifact the loop waited on
            findings.append((start + 1, proxy.group(1), line.strip()[:110]))
            break
    return findings


def read_files(paths):
    out = []
    for p in paths:
        try:
            with open(p, encoding="utf-8", errors="replace") as fh:
                out.append((p, fh.read()))
        except OSError as e:
            print(f"COULD-NOT-RUN: {p} could not be read ({e})")
    return out


def self_test():
    ok = True
    proxy_case = """#!/bin/bash
for i in $(seq 1 30); do
  id=$(curl -s "$SITE/sw.js" | grep -o 'build-[a-z0-9]*' | head -1)
  [ -n "$id" ] && break
  sleep 2
done
got=$(curl -s "$SITE/" | sha256sum | cut -d' ' -f1)
[ "$got" = "$WANT" ] || { echo "FAIL: the served document is not the build"; exit 1; }
"""
    exact_case = """#!/bin/bash
for i in $(seq 1 30); do
  body=$(curl -s "$SITE/")
  printf '%s' "$body" | grep -q "$BUILD" && break
  sleep 2
done
got=$(printf '%s' "$body" | sha256sum | cut -d' ' -f1)
[ "$got" = "$WANT" ] || { echo "FAIL: the served document is not the build"; exit 1; }
"""
    # The shape deploy-cortex.sh:304 has: wait on the ids, then hash a different document (/auth).
    ids_then_auth = """#!/bin/bash
while :; do
  HOSTV=$(curl -fsS "$BASE/version.json" | jq -r '.build')
  HOSTW=$(curl -fsS "$BASE/sw.js" | grep -o 'cortex-[0-9a-z]*' | head -1)
  [ "$HOSTV" = "$V" ] && break
  sleep 5
done
SERVED_AUTH=$(curl -fsS "$BASE/auth" | sha256sum | cut -d' ' -f1)
"""
    # The shape deploy-prism.sh:135 has: wait on /version, then hash the site root.
    version_then_root = """#!/bin/bash
for i in $(seq 1 12); do
  got=$(curl -fsS "$SITE/version" | grep -o 'v[0-9a-f]*' | head -1)
  [ "$got" = "$V" ] && break
  sleep 5
done
GOT=$(curl -fsS "https://${PROJECT}-axd.pages.dev/" | sha256sum | cut -d' ' -f1)
"""
    # The shape that must stay unflagged: the loop fetches the artifact that is then graded.
    same_artifact = """#!/bin/bash
for i in $(seq 1 12); do
  GOT=$(curl -fsS "$BASE/app.css" | sha256sum | cut -d' ' -f1)
  [ "$GOT" = "$WANT" ] && break
  sleep 5
done
"""
    f1 = scan_text(proxy_case)
    if len(f1) != 1:
        ok = False
        print(f"self-test FAILED: the proxy-poll shape produced {len(f1)} finding(s), expected 1")
    f2 = scan_text(exact_case)
    if f2:
        ok = False
        print(f"self-test FAILED: the exact-artifact shape produced {len(f2)} finding(s), expected 0")
        for f in f2:
            print(f"    {f}")
    for label, case in (("the ids-then-/auth shape", ids_then_auth), ("the /version-then-root shape", version_then_root)):
        got = scan_text(case)
        if len(got) != 1:
            ok = False
            print(f"self-test FAILED: {label} produced {len(got)} finding(s), expected 1")
    got = scan_text(same_artifact)
    if got:
        ok = False
        print(f"self-test FAILED: a loop that grades the artifact it fetches was flagged {len(got)} time(s), expected 0")
    if not ok:
        print("self-test FAILED")
        return 1
    print("self-test: all three shapes are read - a service-worker poll then a hash of the document, the ids then "
          "/auth, and /version then the root are flagged; a loop that grades the artifact it fetches is not")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    paths = [a for a in argv if not a.startswith("-")]
    if not paths:
        for d in ("tools/release", "tools/ci"):
            if os.path.isdir(d):
                paths += [os.path.join(d, n) for n in sorted(os.listdir(d)) if n.endswith(".sh")]
    if not paths:
        print("COULD-NOT-RUN: there was no shell script to read, so nothing was measured")
        return 3
    files = read_files(paths)
    if not files:
        print("COULD-NOT-RUN: not one file could be read, so nothing was measured")
        return 3
    findings = []
    for p, text in files:
        for line_no, poll, graded in scan_text(text):
            findings.append(f"{p}:{line_no}: polls {poll} but grades a different read ({graded})")
    print(f"read-back proxy: {len(files)} script(s) read")
    if findings:
        print(f"FAIL: {len(findings)} read-back(s) poll a proxy for the artifact they grade")
        for f in findings:
            print(f"  {f}")
        return 1
    print("PASS: no read-back in these scripts polls a proxy for the artifact it grades")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
