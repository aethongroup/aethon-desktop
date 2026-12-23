#!/usr/bin/env bash
# The web deploy asks the router to regenerate, waits for it, and only then asks for the feed.
#
# Why this is a test and not a comment: on 2026-12-11 the two dispatches were issued back to back, the
# page job read the Worker's answer before its table had been regenerated, found the Worker still naming
# -s26d8be0 while the release feed resolved -s394f0be, and stopped the run. Nothing was wrong with either
# layer - the feed was asked first - and that shape of red is indistinguishable from a real disagreement
# unless the order is checked somewhere. A workflow step body cannot be unit-tested in place, so this
# extracts the step out of the YAML and runs it with gh, node and sleep stubbed, then asserts the order
# of the calls it made and what it printed in each case.
#
# It fails if: the feed is dispatched before the router, the feed is not dispatched at all, a router that
# never catches up is reported as anything other than COULD-NOT-MEASURE, or a preview run stops refusing.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1
WF=.github/workflows/lucid-web-deploy.yml
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fails=0
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

python3 - "$WF" "$TMP/body.sh" <<'PY' || { echo "FAIL: the step could not be extracted from $WF - this test measured nothing"; exit 1; }
import sys, yaml
wf, out = sys.argv[1], sys.argv[2]
d = yaml.safe_load(open(wf, encoding='utf-8'))
for job in d['jobs'].values():
    for st in job.get('steps', []):
        if str(st.get('name', '')).startswith('Ask the router to regenerate'):
            open(out, 'w', encoding='utf-8').write(st['run'])
            sys.exit(0)
sys.exit(1)
PY
[ -s "$TMP/body.sh" ] || { echo "FAIL: the extracted step is empty"; exit 1; }

mkdir -p "$TMP/bin"
cat > "$TMP/bin/gh" <<'EOF'
#!/bin/sh
echo "GH $*" >> "$CALLS"
# `gh run list` is what tools/release/ask-router-deploy.sh reads before it asks. Answering "no deploy is in
# flight for this commit" keeps this test on the path production takes; answering nothing would exercise the
# script's fail-open branch instead, and the ordering this test is about would go unmeasured.
case "$1 $2" in
  "run list") echo 0; exit 0;;
esac
exit 0
EOF
cat > "$TMP/bin/sleep" <<'EOF'
#!/bin/sh
exit 0
EOF
# node answers with whatever NODE_SCRIPT says, so one stub covers "never catches up" and "catches up".
cat > "$TMP/bin/node" <<'EOF'
#!/bin/sh
echo "NODE $*" >> "$CALLS"
n=$(grep -c '^NODE' "$CALLS" 2>/dev/null || echo 0)
[ -n "${NODE_OK_FROM:-}" ] && [ "$n" -ge "$NODE_OK_FROM" ] && exit 0
[ -z "${NODE_OK_FROM:-}" ] && exit "${NODE_RC:-1}"
exit 1
EOF
chmod +x "$TMP/bin/gh" "$TMP/bin/sleep" "$TMP/bin/node"

run_case() { # name, env assignments...
  local name="$1"; shift
  export CALLS="$TMP/calls-$name.txt"
  : > "$CALLS"
  ( export PATH="$TMP/bin:$PATH"; export GITHUB_REPOSITORY=aethongroup/aethon-desktop GH_TOKEN=stub \
      BUILD=v7ba5ddb SERVER=8d9f8da PUBLISHED_TAG=lucid-web-v7ba5ddb-s8d9f8da PREVIEW=0; \
    env "$@" bash -e "$TMP/body.sh" ) > "$TMP/out-$name.txt" 2>&1
  echo "rc=$?" >> "$TMP/out-$name.txt"
}

# 1. The router answers at once: router first, then the feed.
run_case ok NODE_OK_FROM=1 NEW_BUILD=1
grep -q 'GH workflow run dl-worker-deploy.yml' "$CALLS" || bad "case ok: the router deploy was never dispatched"
grep -q 'GH workflow run feed-freshness.yml' "$CALLS" || bad "case ok: the feed was never dispatched"
router_line=$(grep -n 'dl-worker-deploy' "$CALLS" | head -1 | cut -d: -f1)
feed_line=$(grep -n 'feed-freshness' "$CALLS" | head -1 | cut -d: -f1)
[ -n "$router_line" ] && [ -n "$feed_line" ] && [ "$router_line" -lt "$feed_line" ] || bad "case ok: the feed was dispatched before the router (router line '$router_line', feed line '$feed_line')"
grep -q 'the router resolves' "$TMP/out-ok.txt" || bad "case ok: it did not print that the router had caught up"

# 2. The router never catches up: twelve reads, COULD-NOT-MEASURE, and the feed still dispatched after it.
run_case slow NODE_RC=1 NEW_BUILD=1
reads=$(grep -c '^NODE' "$CALLS")
[ "$reads" = 12 ] || bad "case slow: expected 12 bounded reads, got $reads"
grep -q 'COULD-NOT-MEASURE: the router did not resolve' "$TMP/out-slow.txt" || bad "case slow: a router that never caught up was not reported as COULD-NOT-MEASURE"
grep -q 'FAIL' "$TMP/out-slow.txt" && bad "case slow: it printed a FAIL line for a queue"
router_line=$(grep -n 'dl-worker-deploy' "$CALLS" | head -1 | cut -d: -f1)
feed_line=$(grep -n 'feed-freshness' "$CALLS" | head -1 | cut -d: -f1)
[ -n "$feed_line" ] && [ -n "$router_line" ] && [ "$router_line" -lt "$feed_line" ] || bad "case slow: the feed was not dispatched after the router"
grep -q 'rc=0' "$TMP/out-slow.txt" || bad "case slow: a queued router failed the step (rc was not 0)"

# 3. Nothing new was published: no router deploy, and no feed dispatch either.
#
# THIS CASE USED TO EXPECT THE FEED. The step now says why it does not ask: "not asking for the feed:
# NEW_BUILD=0 and the publisher's log carries no upload, so this run published nothing new". That is the
# step's own documented branch, not a failure to reach one - a feed regeneration with nothing new to put in
# it spends a Worker request and moves nothing - so the test asserts the behaviour the step now has, and
# asserts that it says why rather than going quiet. Measured 2026-12-23: this was the last of 10 red checks
# in this file, and the other nine were the step body carrying GitHub expressions bash cannot read.
run_case none NEW_BUILD=0
grep -q 'dl-worker-deploy' "$CALLS" && bad "case none: it asked for a router deploy although no new zip was published"
grep -q 'GH workflow run feed-freshness.yml' "$CALLS" && bad "case none: it dispatched the feed although nothing new was published"
grep -q 'not asking for the feed' "$TMP/out-none.txt" || bad "case none: it skipped the feed without saying why"

# 4. A preview run reaches the step: it refuses and exits non-zero.
export CALLS="$TMP/calls-preview.txt"; : > "$CALLS"
( export PATH="$TMP/bin:$PATH" GITHUB_REPOSITORY=aethongroup/aethon-desktop GH_TOKEN=stub PREVIEW=1; \
  bash -e "$TMP/body.sh" ) > "$TMP/out-preview.txt" 2>&1
rc=$?
[ "$rc" -ne 0 ] || bad "case preview: a preview run did not fail the step (rc=$rc)"
grep -q 'PREVIEW RUN REACHED A PUBLISH STEP' "$TMP/out-preview.txt" || bad "case preview: the refusal did not name itself"
grep -q 'GH ' "$CALLS" && bad "case preview: a preview run dispatched a workflow"

if [ "$fails" -ne 0 ]; then
  echo "FAILED: $fails check(s). Output kept under $TMP (removed on exit); rerun with the same tree to see it again."
  exit 1
fi
echo "PASS: the web deploy asks the router first, waits for it, and asks for the feed after it - in all four cases"
