#!/usr/bin/env python3
"""A step that reads a host after an upload in the same job must wait, and say what it waited.

THE RULE, and it is the message this check prints when it fails:

    a step that reads a host after an upload either waits visibly with a named window, or calls a shared
    reader that does, and if the wait is inside the reader the step's name says so.

WHY. Pages and Workers propagate, so a read taken the second an upload returns is answered by the previous
deploy. Measured 2026-12-18 on run 50267675462: forge 1.0.46 published, the readback fetched the previous
documents, the run went red for a deploy that had worked, and four minutes later the same four checks passed
against the same host. A fixed sleep is a guess; a named window with a bound is a wait.

WHAT THIS DOES NOT DO. It does not decide whether a step can produce a false red - that is a reading of the
step, not a pattern. Four steps in this tree read a host after an upload and two of them already refuse to be
wrong (NOT YET, NOT MEASURED) without waiting at all; they are named in the baseline with that reason rather
than excused silently.

Usage:
  lint-readback-waits.py [--self-test] [--baseline tools/ci/readback-baseline.json] [PATH ...]
Exit: 0 clean, 1 a read that neither waits nor is named, 2 bad invocation, 3 could not read.
"""
import json
import os
import re
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

UPLOAD = re.compile(r"wrangler(@[\d.]+)?\s+(pages\s+)?deploy|wrangler\s+deploy|gh\s+release\s+upload|gh\s+release\s+create|npm\s+publish|pages\s+deploy", re.I)
# A read is a fetch of a URL. A step whose NAME mentions provenance is not a read; that mistake counted a
# dispatch and a commit as host reads the first time this survey was run by hand.
READ = re.compile(r"curl\s+[^\n]*https?://|--url\s+\"?https?://|fetch\(\s*['\"]https?://|assert-live-version\.sh|health-gate\.mjs|feed-readback\.mjs", re.I)
# A control API is not the host this job deployed: the Cloudflare API answers the same before and after an
# upload, and reading it after a deploy says nothing about propagation. Only a read of the surface itself
# belongs to this class.
CONTROL_API = re.compile(r"api\.cloudflare\.com|api\.github\.com|raw\.githubusercontent\.com", re.I)
WAIT = re.compile(r"sleep\s+\d|for\s+\w+\s+in\s+\$\(seq|--wait\s+\d|--retry|until\s|while\s+:", re.I)
WINDOW = re.compile(r"WINDOW|window|deadline|[0-9]+\s*(?:s|sec|secs|second|seconds|minutes?)\b", re.I)
# Readers that poll inside themselves. A step that calls one waits, but the wait is one file away, so the
# step's name has to say it - otherwise a reader of the workflow cannot see that anything waited.
WAITING_READER = re.compile(r"assert-live-version\.sh|health-gate\.mjs|feed-readback\.mjs|check-served-provenance\.mjs\s+--url\s+\S+\s+--wait", re.I)
NAME_SAYS_WAIT = re.compile(r"read-?back|read back|waits?|polls?|prove", re.I)


def steps_of(text):
    lines = text.split("\n")
    out = []
    job = "?"
    current = None
    for i, line in enumerate(lines):
        m = re.match(r"^  ([A-Za-z0-9_-]+):\s*$", line)
        if m:
            job = m.group(1)
            if current:
                out.append(current)
                current = None
            continue
        sm = re.match(r"^(\s*)- (?:name|uses):\s*(.*)$", line)
        if sm:
            if current:
                out.append(current)
            current = [i + 1, job, (sm.group(2) or "").strip("'\""), []]
            continue
        if current is not None:
            current[3].append(line)
    if current:
        out.append(current)
    return [(ln, j, name, "\n".join(body)) for ln, j, name, body in out]


def findings(paths, baseline):
    out = []
    for path in paths:
        text = open(path, encoding="utf-8", errors="replace").read()
        rel = os.path.relpath(path, ROOT)
        by_job = {}
        for ln, job, name, body in steps_of(text):
            by_job.setdefault(job, []).append((ln, name, body))
        for job, steps in by_job.items():
            uploaded = False
            for ln, name, body in steps:
                if UPLOAD.search(body):
                    uploaded = True
                    continue
                if not uploaded or not READ.search(body):
                    continue
                if CONTROL_API.search(body) and not re.search(r"curl[^\n]*https?://(?!api\.|raw\.)", body, re.I):
                    continue
                key = "%s|%s|%s" % (rel, job, name)  # keyed on the step NAME, not its line: a line number moves under any edit above it, and a baseline that churns is a baseline nobody reads
                if key in baseline:
                    continue
                waits = bool(WAIT.search(body)) and bool(WINDOW.search(body))
                reader = bool(WAITING_READER.search(body))
                if waits:
                    continue
                if reader and NAME_SAYS_WAIT.search(name):
                    continue
                if reader:
                    why = "waits inside a reader whose name does not say it waits"
                elif WAIT.search(body):
                    why = "waits but names no window, so the wait has no bound a reader can see"
                else:
                    why = "reads the host once, so it can fail on propagation alone"
                out.append((rel, job, ln, name, why))
    return out


def main(argv):
    paths, baseline_path, self_test = [], os.path.join(ROOT, "tools", "ci", "readback-baseline.json"), False
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--self-test":
            self_test = True
            i += 1
        elif a == "--baseline":
            baseline_path = argv[i + 1]
            i += 2
        elif a.startswith("-"):
            print("unknown argument %s" % a, file=sys.stderr)
            return 2
        else:
            paths.append(a)
            i += 1
    if self_test:
        return run_self_test()

    if not paths:
        paths = [os.path.join(ROOT, ".github", "workflows")]
    if not os.path.isdir(paths[0]):
        print("COULD-NOT-RUN: %s does not exist, so no workflow was read" % paths[0])
        return 3
    files = [os.path.join(paths[0], f) for f in sorted(os.listdir(paths[0])) if f.endswith((".yml", ".yaml"))]
    if not files:
        print("COULD-NOT-RUN: no workflow file under %s" % paths[0])
        return 3

    baseline = {}
    if os.path.exists(baseline_path):
        try:
            baseline = json.load(open(baseline_path, encoding="utf-8")).get("named") or {}
        except (OSError, ValueError) as e:
            print("COULD-NOT-RUN: the baseline could not be read (%s), so every read would look new" % e)
            return 3

    found = findings(files, baseline)
    # The stale check needs every read, including the ones the baseline already names - a scan that skips
    # them reports every named entry as stale, which is what this did on its first run.
    seen = set("%s|%s|%s" % (rel, job, name) for rel, job, ln, name, why in findings(files, {}))
    for rel, job, ln, name, why in found:
        # PATH:LINE FIRST. gate-vs-base reads findings through tools/ci/findings.py, whose shape starts with the
        # path; a finding that began with "FAIL: " could not be attributed, so this gate's rows could never be
        # recorded as pre-existing and every one of them read as this push's.
        print("%s:%d  job %s step %r %s." % (rel, ln, job, name, why))
    stale = sorted(k for k in baseline if k not in seen)
    for k in stale:
        print("STALE: %s is named in the baseline and no longer reads a host after an upload; remove the entry." % k)
    if found or stale:
        print("FAIL: the rule is - a step that reads a host after an upload either waits visibly with a named window, "
              "or calls a shared reader that does, and if the wait is inside the reader the step's name says so.")
        return 1
    print("PASS: %d workflow(s) read; every step that reads a host after an upload in the same job waits with a named "
          "window, calls a reader whose name says it waits, or is named in the baseline with a reason" % len(files))
    return 0


def run_self_test():
    bad = 0
    with tempfile.TemporaryDirectory() as tmp:
        os.makedirs(os.path.join(tmp, ".github", "workflows"))

        def wf(name, body):
            p = os.path.join(tmp, ".github", "workflows", name)
            open(p, "w", encoding="utf-8").write(body)
            return p

        def check(label, body, want):
            nonlocal bad
            p = wf("t.yml", body)
            got = findings([p], {})
            ok = len(got) == want
            print(("PASS: " if ok else "FAIL: ") + label + (" (%d finding(s))" % len(got)))
            if not ok:
                bad += 1

        head = "name: t\non: push\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n"
        up = "      - name: Deploy\n        run: npx wrangler pages deploy public --project-name x\n"
        check("a read with no wait is a finding", head + up + "      - name: The host answers\n        run: curl -fsS https://example.test/build.json\n", 1)
        check("a read that polls with a window is not", head + up + "      - name: The host answers\n        run: |\n          WINDOW=120\n          for i in $(seq 1 12); do curl -fsS https://example.test/build.json && break; sleep 10; done\n", 0)
        check("a shared reader whose name says it reads back is not", head + up + "      - name: The shared version read-back\n        run: bash tools/release/assert-live-version.sh https://example.test 1.0.0 v1\n", 0)
        check("a shared reader whose name does not say it waits is a finding", head + up + "      - name: Check the site\n        run: bash tools/release/assert-live-version.sh https://example.test 1.0.0 v1\n", 1)
        check("a read before any upload is not this class", head + "      - name: Check the site\n        run: curl -fsS https://example.test/build.json\n" + up, 0)
        check("a step whose name mentions provenance but fetches nothing is not a read", head + up + "      - name: Record it, so provenance can trace this surface\n        run: git commit -m x\n", 0)
    if bad:
        print("FAIL: %d self-test case(s)" % bad)
        return 1
    print("PASS: the readback rule behaves on all six planted shapes")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
