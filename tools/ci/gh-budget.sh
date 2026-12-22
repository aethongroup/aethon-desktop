#!/usr/bin/env bash
# gh-budget.sh - how much of the installation's hourly GitHub window this run spends.
#
# Why: on 2026-12-22 at 01:11Z the compare API answered 403 with x-ratelimit-remaining 0, reset fifteen minutes
# out. The window is 5,000 requests an HOUR, and nothing we had could say which workflow spent them: a static
# count of `gh api` sites times runs came to a fifth of the window, so the rest is loops, matrix legs and
# pagination, none of which a grep can see. This measures the spend instead of guessing it.
#
#   bash tools/ci/gh-budget.sh start     # first step of a job
#   bash tools/ci/gh-budget.sh end       # last step, `if: always()`
#
# It reads /rate_limit, which costs nothing, and writes the used/remaining pair and the delta for this job to the
# run summary and to the log. Two rows per job, and a job that spends a fifth of a window is visible as one.
#
# What it cannot say: calls made by a step that runs in a different job, and anything spent after `end`. Those are
# attributed to the job that made them, which is the point.
#
# A PAT IS SHARED AND GITHUB_TOKEN IS NOT. Measured from this sandbox, a three-second gap between start and end read
# a delta of 15 requests, because every lane using that PAT is inside the same window. Inside a workflow the token is
# minted for the run, so the delta there is this run's own spend - which is where this is meant to be used.
set -uo pipefail
MODE=${1:-}
case "$MODE" in start|end) : ;; *) echo "usage: gh-budget.sh start|end" >&2; exit 2 ;; esac
TOKEN=${GH_TOKEN:-${GITHUB_TOKEN:-}}
if [ -z "$TOKEN" ]; then echo "gh-budget: COULD-NOT-RUN: no token in GH_TOKEN or GITHUB_TOKEN, so the window was not read"; exit 3; fi
# ONE FILE PER JOB, NOT PER PROCESS. The first version used $$ and the start and end calls are separate processes,
   # so the end call never found the start row and refused every time - which is how this was caught.
# AN OPTIONAL LABEL, so one job can be attributed step by step. Without it the key is the job and a second start
# overwrites the first baseline - which is right for a job total and wrong for "which step spent the 193". Measured
# 2026-12-22: one feed run spent 193 core requests against a 5,000 window and the job total could not say which step
# it was, so the fix was known to be needed and not where it belonged.
LABEL=$(printf '%s' "${2:-job}" | tr -c 'A-Za-z0-9_.-' '-' | cut -c1-40)
TMP="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/gh-budget.${GITHUB_RUN_ID:-local}.${GITHUB_JOB:-job}.${LABEL}"
if [ "$MODE" = start ]; then
  CODE=$(curl -sS -o "$TMP.json" -w '%{http_code}' --max-time 30 -H "Authorization: Bearer $TOKEN" -H 'accept: application/vnd.github+json' https://api.github.com/rate_limit || echo 000)
  if [ "$CODE" != 200 ]; then echo "gh-budget: COULD-NOT-RUN: /rate_limit answered $CODE at the start of this job, so its spend is not measured"; exit 3; fi
  python3 - "$TMP.json" <<'PY' > "$TMP.start"
import json,sys
d=json.load(open(sys.argv[1]))['resources']
print(d['core']['used'], d['core']['limit'], d['core']['reset'], d['graphql']['used'])
PY
  echo "gh-budget: start [$LABEL] core $(cut -d' ' -f1 "$TMP.start")/$(cut -d' ' -f2 "$TMP.start") graphql $(cut -d' ' -f4 "$TMP.start")"
  exit 0
fi
if [ ! -s "$TMP.start" ]; then echo "gh-budget: COULD-NOT-RUN: no start row was taken, so this job's spend is unknown rather than zero"; exit 3; fi
export GH_BUDGET_LABEL="$LABEL"
CODE=$(curl -sS -o "$TMP.end.json" -w '%{http_code}' --max-time 30 -H "Authorization: Bearer $TOKEN" -H 'accept: application/vnd.github+json' https://api.github.com/rate_limit || echo 000)
if [ "$CODE" != 200 ]; then echo "gh-budget: COULD-NOT-RUN: /rate_limit answered $CODE at the end of this job, so its spend is unknown rather than zero"; exit 3; fi
python3 - "$TMP.start" "$TMP.end.json" <<'PY'
import json,sys
s=open(sys.argv[1]).read().split()
d=json.load(open(sys.argv[2]))['resources']
used0, limit, reset0, gql0 = int(s[0]), int(s[1]), int(s[2]), int(s[3])
used1, gql1 = d['core']['used'], d['graphql']['used']
delta = used1 - used0
gdelta = gql1 - gql0
# A window that turned over between start and end makes the delta negative; that is not a spend of less than
# nothing, it is a different window, and saying so is the whole point of keeping the resets.
turned = d['core']['reset'] != reset0
line = (f"gh-budget: [{os.environ.get('GH_BUDGET_LABEL','job')}] spent {delta} core request(s) and {gdelta} graphql point(s) "
        f"(window {used1}/{limit})" + (" - THE WINDOW TURNED OVER during this job, so the delta is across two windows and understates the spend" if turned else ""))
print(line)
import os
summary = os.environ.get('GITHUB_STEP_SUMMARY')
if summary:
    with open(summary,'a') as f:
        f.write(f"- {line}\n")
PY
rm -f "$TMP" "$TMP.start" "$TMP.json" "$TMP.end.json"
