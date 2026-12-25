#!/usr/bin/env bash
# Planted cases for the wait inside downloads-page.yml's ask-main-receipt job. Run: bash tools/ci/ask-main-receipt-wait.test.sh
#
# Why this file exists: on 2026-12-25 release lucid-web-v1.10.165-d777216-sc3ab5c2 (run 51821576494) the page
# named the tag at 18:11:02Z, eighteen minutes into the receipt's wait, and the job red-ed at 18:22:50Z saying
# the release may not have reached the page - because it was waiting for the *run* it was given to finish rather
# than for the *page* to name the tag. The release was live. The same wait also pushed the run past its own
# declared ceiling and red-ed the stuck-run watchdog for the same reason: one landing, two reds, neither about a
# missing release. These cases pin the shape that replaced it: pass the moment the page names the tag, and say
# which of the two ways it did not when the bound expires.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 2
WORKFLOW=.github/workflows/downloads-page.yml
pass=0; fail=0
ok() { pass=$((pass + 1)); echo "PASS: $*"; }
no() { fail=$((fail + 1)); echo "FAIL: $*"; }

# The step is extracted from the workflow rather than copied, so a case cannot pass against a script that is no
# longer the one the workflow runs.
python3 - "$WORKFLOW" > /tmp/receipt-step.$$ <<'PY'
import sys
s = open(sys.argv[1], encoding='utf-8').read()
i = s.index('      - name: The page names this release, or this says which of the two ways it did not')
j = s.index('\n  who-asked:', i)
body = s[i:j].split('        run: |\n', 1)[1]
sys.stdout.write('\n'.join(l[10:] if l.startswith(' ' * 10) else l for l in body.split('\n')))
PY
STEP=/tmp/receipt-step.$$
trap 'rm -rf "$BIN" "$STEP"' EXIT
bash -n "$STEP" || { echo "FAIL: the step does not parse"; exit 1; }

BIN=$(mktemp -d)
cat > "$BIN/gh" <<'EOS'
#!/usr/bin/env bash
if [[ "$*" == *"/jobs"* ]]; then echo "${DEPLOY:-completed/success}"; exit 0; fi
cat "$RUN_STATE_FILE" 2>/dev/null || exit 1
EOS
cat > "$BIN/curl" <<'EOS'
#!/usr/bin/env bash
out=""; for ((i=1;i<=$#;i++)); do [ "${!i}" = "-o" ] && { j=$((i+1)); out="${!j}"; }; done
n=$(( $(cat "$PAGE_COUNT" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$PAGE_COUNT"
[ "${PAGE_UNREADABLE:-0}" = "1" ] && exit 7
if [ "${PAGE_AFTER:-0}" != "0" ] && [ "$n" -ge "${PAGE_AFTER}" ]; then cp "$PAGE_JSON" "$out"; exit 0; fi
echo '{"products":{"lucid":{"platforms":{"web":{"tag":"something-else"}}}}}' > "$out"; exit 0
EOS
chmod +x "$BIN/gh" "$BIN/curl"

TAG=lucid-web-v1.10.165-d777216-sc3ab5c2
echo "{\"products\":{\"lucid\":{\"platforms\":{\"web\":{\"tag\":\"$TAG\"}}}}}" > "$BIN/page.json"
echo "in_progress -" > "$BIN/state"
echo "completed success" > "$BIN/state-done"

run_case() { # $1 = extra env assignments, as `env K=V ...`
  ( PATH="$BIN:$PATH" GH_TOKEN=x RUN=111 TAG="$TAG" SITE=https://datum-dl.pages.dev \
    GITHUB_REPOSITORY=o/r RECEIPT_BOUND=3 RECEIPT_STEP=1 PAGE_COUNT="$BIN/count.$$" \
    RUN_STATE_FILE="$BIN/state" PAGE_JSON="$BIN/page.json" env $1 bash "$STEP" > "$BIN/out.txt" 2>&1; echo $? > "$BIN/rc" )
  RC=$(cat "$BIN/rc"); OUT=$(cat "$BIN/out.txt"); rm -f "$BIN/count.$$"
}

run_case "PAGE_AFTER=2"
if [ "$RC" = "0" ] && grep -q "the page names $TAG" <<<"$OUT"; then
  ok "a page that names the tag passes, and says how long it took: $(grep 'the page names' <<<"$OUT")"
else
  no "a page that names the tag did not pass (exit $RC): $(head -2 <<<"$OUT" | tr '\n' ' ')"
fi

run_case "PAGE_AFTER=0 RUN_STATE_FILE=$BIN/state-done"
if [ "$RC" = "1" ] && grep -q "finished (success) and the page still does not name" <<<"$OUT" && grep -q "reached nobody" <<<"$OUT"; then
  ok "a run that finished without publishing reds, and names its conclusion"
else
  no "the finished-without-publishing case is wrong (exit $RC): $(grep FAIL <<<"$OUT" | head -1)"
fi

run_case "PAGE_AFTER=0"
if [ "$RC" = "1" ] && grep -q "still in_progress" <<<"$OUT" && grep -q "stall or a queue" <<<"$OUT"; then
  ok "a run that never finished reds, and says it is a stall rather than a generator"
else
  no "the never-finished case is wrong (exit $RC): $(grep FAIL <<<"$OUT" | head -1)"
fi

run_case "PAGE_UNREADABLE=1"
if [ "$RC" = "3" ] && grep -q "COULD-NOT-RUN" <<<"$OUT"; then
  ok "an unreadable page is COULD-NOT-RUN, not a verdict about the release"
else
  no "an unreadable page was not COULD-NOT-RUN (exit $RC): $(head -1 <<<"$OUT")"
fi

echo ""
echo "$pass passed, $fail failed"
[ "$fail" = "0" ]
