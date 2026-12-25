#!/usr/bin/env bash
# Refuse a workflow job that calls a script from this repository without checking the repository out.
#
# Why this exists: mint-app-token.yml shipped on 2026-12-25 with a job that ran
# `bash tools/ci/credential-preflight.sh` and never checked anything out, so the step failed with
# "no such file" - which reads like a broken credential rather than a missing step, and every lane that
# inherited the file inherited the noise. A workflow is not the tree; a runner starts empty.
#
# What counts as calling the tree: a run: line that invokes bash/sh/node/python/python3 on a path under
# tools/ (with or without $GITHUB_WORKSPACE and a leading ./), and a step that uses a local action
# (uses: ./...). What satisfies it: a step in the SAME job with `uses: actions/checkout`.
# A job that only calls a reusable workflow (job-level uses:) has no steps and is skipped.
#
# Verdicts: 0 PASS, 1 FAIL (named file and job), 2 usage error. --self-test proves the detector offline.
set -uo pipefail

say() { printf '%s\n' "$*"; }
usage() { sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }

scan() { # scan <dir>
  python3 - "$1" <<'PY'
import glob, os, re, sys

root = sys.argv[1]
files = sorted(glob.glob(os.path.join(root, ".github", "workflows", "*.yml")) +
               glob.glob(os.path.join(root, ".github", "workflows", "*.yaml")))
job_re = re.compile(r'^  ([A-Za-z0-9_.-]+):\s*$')
reusable_re = re.compile(r'^    uses:\s*\S')
checkout_re = re.compile(r'uses:\s*actions/checkout')
local_action_re = re.compile(r'uses:\s*\./')
tree_call_re = re.compile(r'\b(bash|sh|node|python3?)\b[^\n]*?(?:\$GITHUB_WORKSPACE/|\./)?tools/')

offenders = []
scanned = 0
for path in files:
    rel = os.path.relpath(path, root)
    in_jobs, job, body = False, None, []

    def finish(job, body, rel):
        if job is None:
            return
        text = "\n".join(body)
        if re.search(r'^    uses:\s*\S', text, re.M) and not re.search(r'^\s{6,}- name:', text, re.M):
            return
        if not (tree_call_re.search(text) or local_action_re.search(text)):
            return
        if checkout_re.search(text):
            return
        what = "a local action" if local_action_re.search(text) and not tree_call_re.search(text) else "a script under tools/"
        offenders.append(f"{rel}: job '{job}' runs {what} but never uses actions/checkout")

    for line in open(path, encoding="utf-8", errors="replace").read().splitlines():
        if line.startswith("jobs:"):
            in_jobs = True
            continue
        if not in_jobs:
            continue
        m = job_re.match(line)
        if m:
            finish(job, body, rel)
            job, body = m.group(1), []
            scanned += 1
            continue
        body.append(line)
    finish(job, body, rel)

for o in offenders:
    print("FAIL: " + o)
if offenders:
    print(f"{len(offenders)} job(s) touch this repository's files without checking it out.")
    sys.exit(1)
print(f"PASS: {scanned} job(s) across {len(files)} workflow file(s); every job that touches the tree checks it out.")
PY
}

self_test() {
  local tmp; tmp=$(mktemp -d); local fails=0
  mkdir -p "$tmp/bad/.github/workflows" "$tmp/good/.github/workflows" "$tmp/reusable/.github/workflows"
  printf 'name: bad\non: workflow_dispatch\njobs:\n  mint:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Prove it\n        run: bash tools/ci/credential-preflight.sh --repo x/y\n' > "$tmp/bad/.github/workflows/bad.yml"
  printf 'name: good\non: workflow_dispatch\njobs:\n  mint:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - name: Prove it\n        run: bash tools/ci/credential-preflight.sh --repo x/y\n' > "$tmp/good/.github/workflows/good.yml"
  printf 'name: reusable\non: workflow_call\njobs:\n  mint:\n    uses: ./.github/workflows/mint-app-token.yml\n' > "$tmp/reusable/.github/workflows/reusable.yml"
  scan "$tmp/bad" >/dev/null 2>&1 && { say "FAIL self-test: a job with no checkout was not caught"; fails=$((fails+1)); } || say "PASS self-test: a job that runs tools/ without a checkout is FAIL"
  scan "$tmp/good" >/dev/null 2>&1 && say "PASS self-test: the same job with a checkout is PASS" || { say "FAIL self-test: a correct job was rejected"; fails=$((fails+1)); }
  scan "$tmp/reusable" >/dev/null 2>&1 && say "PASS self-test: a reusable-workflow job is skipped, not failed" || { say "FAIL self-test: a reusable job was rejected"; fails=$((fails+1)); }
  rm -rf "$tmp"
  if [ "$fails" = 0 ]; then say "self-test: $fails failures"; exit 0; fi
  say "self-test: $fails failure(s)"; exit 1
}

case "${1:-}" in
  --self-test) self_test ;;
  -h|--help) usage ;;
  "") scan "${REPO_ROOT:-.}" ;;
  *) scan "$1" ;;
esac
