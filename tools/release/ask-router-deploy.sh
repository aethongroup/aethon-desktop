#!/usr/bin/env bash
# Ask for a router deploy, unless one for this commit is already in flight.
#
# Why this exists. dl-worker-deploy.yml regenerates the router's static /latest rules from the release feed,
# and five places dispatch it: a CORTEX desktop publish, a LUCID web deploy, a PRISM desktop build, a PRISM
# web release, and feed-on-release.yml when the feed moves. They all ask for the same regeneration, from the
# same feed, for the same commit - so on a push to main that several lanes react to, the same commit is
# dispatched several times. Measured on 2026-12-11 between 08:52Z and 09:08Z: fourteen runs carrying six
# distinct SHAs, one of them dispatched four times in 37 seconds. Each duplicate queues behind the shared
# `dl-worker-aethon-dl` concurrency group and cancels the run already waiting there, so the duplicates do not
# make the deploy faster, they make it lose runs.
#
# The rule: ask once per commit. A run of dl-worker-deploy.yml for the same SHA that is queued or running
# already covers this caller, because the deploy reads the tree and the feed at its own run time, which is
# after this caller published.
#
# A read that fails asks anyway. Not asking could leave a /latest route pointing at the previous build, and
# that is worse than one extra deploy: the direction of the failure is chosen, not fallen into.
#
# usage: ask-router-deploy.sh [sha]        (default: $GITHUB_SHA, then the local HEAD)
# exit:  0 asked, or a deploy was already in flight; 1 the dispatch itself was refused.
set -uo pipefail

# --- self-test ------------------------------------------------------------------------------------
# A stub gh on PATH answers the two calls this script makes, so every refusal path is exercised without
# touching GitHub. The case that matters is the permission one: it must read as could-not-measure, in
# the API's own words, and never as a failed build.
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || exit 1
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
if [ "$1" = "run" ] && [ "$2" = "list" ]; then
  case "${RUNLIST_MODE:-empty}" in
    empty)  echo '0'; exit 0 ;;   # a clean read: the --jq this script asks for prints a count, not the array
    two)    echo '2'; exit 0 ;;
    junk)   echo 'not-a-number'; exit 0 ;;
    fail)   echo 'HTTP 500: Internal Server Error' >&2; exit 1 ;;
  esac
fi
if [ "$1" = "workflow" ] && [ "$2" = "run" ]; then
  case "${FAKE_MODE:-ok}" in
    ok) echo "https://github.com/x/y/actions/runs/1"; exit 0 ;;
    permission) echo "HTTP 403: Resource not accessible by integration (https://api.github.com/repos/x/y/actions/workflows/12345/dispatches)" >&2; exit 1 ;;
    ratelimit) echo "HTTP 403: API rate limit exceeded for user ID 1" >&2; exit 1 ;;
    boom) echo "HTTP 500: Internal Server Error" >&2; exit 1 ;;
  esac
fi
echo "stub gh: unexpected call: $*" >&2; exit 99
STUB
  chmod +x "$st/bin/gh"
  n=0; bad=0
  t() { # <name> <want rc> <mode> <want text> [<runlist mode>] [<must also appear>] [<must NOT appear>]
    local name=$1 want_rc=$2 mode=$3 want=$4 rl=${5:-empty} also=${6:-} not=${7:-} out rc
    out=$(PATH="$st/bin:$PATH" FAKE_MODE="$mode" RUNLIST_MODE="$rl" GITHUB_REPOSITORY=x/y bash "$0" abcdef123456 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ] || ! printf '%s' "$out" | grep -qF "$want"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc (wanted $want_rc), wanted '$want'"; printf '%s\n' "$out" | sed 's/^/    /'
    elif [ -n "$also" ] && ! printf '%s' "$out" | grep -qF "$also"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, but it never printed '$also'"; printf '%s\n' "$out" | sed 's/^/    /'
    elif [ -n "$not" ] && printf '%s' "$out" | grep -qF "$not"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, but it printed '$not', which it must not when the read was clean"; printf '%s\n' "$out" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  t asked 0 ok 'asked for the router deploy'
  t refused-for-permission-is-could-not-measure 3 permission 'COULD-NOT-MEASURE: the router deploy was refused'
  t refused-for-permission-names-the-scope 3 permission 'lacks actions: write'
  t refused-for-permission-quotes-the-api 3 permission 'Resource not accessible by integration'
  t rate-limit-is-could-not-measure 3 ratelimit 'COULD-NOT-MEASURE'
  t server-error-is-a-failure 1 boom 'FAIL: the router deploy could not be dispatched'
  # THE CASES THAT REACH THE RUN-LIST VERDICT. Without them the check at line 81 was never read: the stub
  # always answered a clean empty list, so inverting that test left every case green. Measured 2026-12-30.
  t already-in-flight-is-not-asked-again 0 ok 'already queued or running' two
  t a-clean-read-does-not-claim-it-could-not-read 0 ok 'asked for the router deploy' empty '' 'note: the run list could not be read'
  t an-unreadable-run-list-still-asks 0 ok 'asked for the router deploy' fail 'note: the run list could not be read' ''
  t a-non-numeric-answer-is-not-a-count 0 ok 'asked for the router deploy' junk 'note: the run list could not be read' ''
  if [ "$bad" -gt 0 ]; then echo "SELF-TEST FAILED: $bad of $n cases did not behave"; exit 1; fi
  echo "SELF-TEST PASS: $n cases - a successful ask is 0, a dispatch refused for want of actions: write is COULD-NOT-MEASURE naming the scope and quoting the API, a spent rate limit is COULD-NOT-MEASURE, a server error is a failure, a deploy already queued is not asked for twice, a clean read does not claim it could not read, and an unreadable or non-numeric run list still asks and says so"
  exit 0
fi

REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
SHA="${1:-${GITHUB_SHA:-}}"
if [ -z "$SHA" ]; then
  SHA=$(git rev-parse HEAD 2>/dev/null || true)
fi
if [ -z "$SHA" ]; then
  echo "COULD-NOT-RUN: no commit to ask about (no argument, no GITHUB_SHA, no git HEAD), so the router deploy was not asked for"
  exit 1
fi

WORKFLOW="dl-worker-deploy.yml"

# gh resolves the repository from the working tree when it has none, and fails before it asks anything.
state=$(gh run list --repo "$REPO" --workflow "$WORKFLOW" --limit 20 \
          --json headSha,status --jq "[.[] | select(.headSha == \"$SHA\") | select(.status == \"queued\" or .status == \"in_progress\" or .status == \"pending\" or .status == \"requested\" or .status == \"waiting\")] | length" 2>/tmp/ask-router-deploy.err)
if [ $? -ne 0 ] || ! printf '%s' "$state" | grep -Eq '^[0-9]+$'; then
  echo "note: the run list could not be read ($(tr '\n' ' ' < /tmp/ask-router-deploy.err | cut -c1-160)), so this asks for the deploy rather than risk leaving a route stale"
  state=0
fi

if [ "$state" -gt 0 ]; then
  echo "a router deploy for ${SHA:0:9} is already queued or running, so this does not ask for another"
  exit 0
fi

if out=$(gh workflow run "$WORKFLOW" --repo "$REPO" --ref main 2>&1); then
  printf '%s\n' "$out" | grep . || true
  echo "asked for the router deploy at ${SHA:0:9}"
  exit 0
fi
# A refused dispatch is not a failed build, and the two must not read the same. On 2026-12-12 two
# products lost their feed rebuild to "HTTP 403: Resource not accessible by integration", which the
# workflow dressed as a wrong release - so the reader went looking at the release instead of at the
# permissions block. A permission the run never had is could-not-measure: nothing about the payload was
# judged, and the run must say so in the API's own words.
case "$out" in
  *"Resource not accessible by integration"*|*"not accessible by integration"*)
    echo "COULD-NOT-MEASURE: the router deploy was refused, not dispatched - the token lacks actions: write for this repository. Nothing about the release was judged by this. The API said: $(printf '%s' "$out" | tr '\n' ' ' | cut -c1-300)"
    exit 3 ;;
  *"rate limit"*|*"API rate limit exceeded"*)
    sleep 5
    if out2=$(gh workflow run "$WORKFLOW" --repo "$REPO" --ref main 2>&1); then
      printf '%s\n' "$out2" | grep . || true
      echo "asked for the router deploy at ${SHA:0:9}, on the second attempt after a rate limit"
      exit 0
    fi
    echo "COULD-NOT-MEASURE: the router deploy could not be dispatched because the API refused it twice on a rate limit, so the allowance is spent rather than anything about the release being wrong. The API said: $(printf '%s' "$out2" | tr '\n' ' ' | cut -c1-300)"
    exit 3 ;;
esac
echo "FAIL: the router deploy could not be dispatched, so the static /latest rules will not be regenerated from this release. The API said: $(printf '%s' "$out" | tr '\n' ' ' | cut -c1-300)"
exit 1
