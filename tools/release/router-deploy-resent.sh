#!/usr/bin/env bash
# Ask for a router deploy again when the one that was asked for was dropped.
#
# Why this exists. The router's deploys share one concurrency group, because two deploys of one Worker is
# the thing the group is for. GitHub keeps one running and one pending run per group: a third arrival
# cancels the pending one. So a push deploy can be cancelled without a single job ever starting, and a
# cancelled run looks exactly like a run that was never asked for - nothing red, nothing to notice, and the
# Worker keeps serving the previous commit while main says otherwise.
#
# Measured 2026-12-19: run 50439526985 sat pending for sixteen minutes behind 50437838189, which spent
# thirty-two minutes in one step and then failed. The deploy landed only because the holder eventually
# died; a fourth arrival in that window would have cancelled it and nobody would have been told.
#
# The rule: a cancelled deploy is not a deploy. When one is cancelled, ask again - but only when nothing
# else already covers the commit, because the ordinary reason a deploy is cancelled is that a newer run
# superseded it, and re-asking for a superseded commit would deploy backwards.
#
# usage: router-deploy-resent.sh <cancelled-run-id>
# exit:  0 asked, or already covered; 1 the dispatch was refused; 3 could not measure
set -uo pipefail

WORKFLOW="dl-worker-push-deploy.yml"
REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"

# --- self-test ------------------------------------------------------------------------------------
# A stub gh answers the reads this script makes, so every branch is exercised without touching GitHub.
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || exit 1
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
# run view <id> --json headSha,conclusion
if [ "$1" = "run" ] && [ "$2" = "view" ]; then
  printf '{"headSha":"%s","conclusion":"%s"}\n' "${FAKE_SHA:-abc123def456}" "${FAKE_CONC:-cancelled}"; exit 0
fi
# run list --workflow=... --json ...
if [ "$1" = "run" ] && [ "$2" = "list" ]; then
  echo "${FAKE_LIST:-[]}"; exit 0
fi
if [ "$1" = "workflow" ] && [ "$2" = "run" ]; then
  case "${FAKE_MODE:-ok}" in
    ok) echo "https://github.com/x/y/actions/runs/2"; exit 0 ;;
    refused) echo "HTTP 403: Resource not accessible by integration" >&2; exit 1 ;;
  esac
fi
echo "stub gh: unexpected call: $*" >&2; exit 99
STUB
  chmod +x "$st/bin/gh"
  n=0; bad=0
  t() { # <name> <want rc> <want text> [env...]
    local name=$1 want_rc=$2 want=$3; shift 3
    local out rc
    out=$(PATH="$st/bin:$PATH" "$@" bash "$0" 99 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ] || ! printf '%s' "$out" | grep -qF "$want"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc (wanted $want_rc), wanted '$want'"; printf '%s\n' "$out" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  # A cancelled run whose commit nothing else covers: ask again.
  t asks-again 0 'asked for the router deploy again' env FAKE_LIST='[]'
  # A cancelled run whose commit a newer run already covers: do not deploy backwards.
  t already-covered 0 'already covered' env FAKE_LIST='[{"databaseId":7,"headSha":"abc123def456","status":"completed","conclusion":"success"}]'
  # A newer run still in flight: also covered.
  t in-flight-covers 0 'already covered' env FAKE_LIST='[{"databaseId":8,"headSha":"abc123def456","status":"in_progress","conclusion":null}]'
  # The dispatch refused is could-not-measure, in the API's own words, not a failure.
  t refused-is-could-not-measure 3 'COULD-NOT-MEASURE' env FAKE_MODE=refused FAKE_LIST='[]'
  echo "self-test: $((n-bad))/$n passed"
  [ "$bad" = 0 ] || exit 1
  exit 0
fi

RUN="${1:?usage: router-deploy-resent.sh <cancelled-run-id>}"
echo "the deploy run $RUN was cancelled, so it did not deploy anything"

view=$(gh run view "$RUN" --repo "$REPO" --json headSha,conclusion 2>&1) || {
  echo "COULD-NOT-MEASURE: the cancelled run could not be read: $view"; exit 3; }
sha=$(printf '%s' "$view" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("headSha") or "")' 2>/dev/null)
[ -n "$sha" ] || { echo "COULD-NOT-MEASURE: the cancelled run names no commit: $view"; exit 3; }
echo "commit $sha"

# Anything already covering this commit - running, queued or successful - makes a second ask wrong: the
# usual reason a run is cancelled is that a newer one superseded it, and deploying the older commit on top
# of the newer one is a rollback nobody asked for.
list=$(gh run list --repo "$REPO" --workflow "$WORKFLOW" --limit 30 --json databaseId,headSha,status,conclusion 2>&1) || {
  echo "COULD-NOT-MEASURE: the deploy runs could not be listed: $list"; exit 3; }
cover=$(printf '%s' "$list" | python3 -c '
import json,sys
try: runs = json.load(sys.stdin)
except Exception: print("unreadable"); raise SystemExit(0)
sha = sys.argv[1]; me = sys.argv[2]
for r in runs:
    if (r.get("headSha") or "") != sha: continue
    if str(r.get("databaseId")) == me: continue
    if r.get("status") in ("queued","in_progress") or r.get("conclusion") == "success":
        print(r.get("databaseId")); break
' "$sha" "$RUN" 2>/dev/null)
case "$cover" in
  unreadable) echo "COULD-NOT-MEASURE: the deploy run list was not JSON"; exit 3 ;;
  "") ;;
  *) echo "commit $sha is already covered by run $cover, so nothing is asked for; a cancelled run that a newer one replaced is not a lost deploy"; exit 0 ;;
esac

if out=$(gh workflow run "$WORKFLOW" --repo "$REPO" --ref main 2>&1); then
  echo "asked for the router deploy again for $sha, because the run that was carrying it was cancelled and nothing else covers it"
  exit 0
fi
echo "COULD-NOT-MEASURE: the router deploy was refused: $out"
exit 3
