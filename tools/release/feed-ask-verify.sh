#!/usr/bin/env bash
# feed-ask-verify: the publish asked the feed for a generation - is one queued that can carry this release?
#
# usage: feed-ask-verify.sh --product P --platform OS --version V [options]
#        feed-ask-verify.sh --tag TAG [options]
#   --product/--platform/--version   the row the publish expects the feed to carry
#   --tag TAG                        or: any row whose tag is TAG (for a caller that knows only its release tag)
#   --ask                            dispatch feed-due.yml before looking (idempotent: it answers the mark)
#   --timeout SECONDS                how long to wait for a generation to appear (default 300)
#   --interval SECONDS               how often to look (default 20)
#   --feed URL                       the feed document (default https://datum-dl.pages.dev/versions.json)
#   --document FILE --runs FILE --releases FILE   read these instead of the network (fixtures)
#
# exits 0 with one line:
#   CARRIES: ...   the document already names it - nothing is owed
#   QUEUED: ...    a generation that started after the newest release is in flight and will carry it
# exits 1 with NOT QUEUED when the timeout passes and nothing can carry it: that is the publish's failure,
#   because the mark was asked for and nothing picked it up.
# exits 3 (COULD-NOT-RUN) when a fact could not be read: that is not a verdict about the feed.
#
# WHY THE PUBLISH DOES NOT WAIT FOR THE ROW ITSELF. Measured on 2026-12-28: the room's Android 1.5.335 published
# at 21:16:19Z and its publish step waited 884s for the row, reading 1.5.329 forty-five times, while the generation
# that carried it was still in its 98-row link check - two minutes to generate, 25 to 40 minutes to check, then a
# deploy. A window inside a publish cannot be honest against that: any number either reds a publish that did
# everything right, or holds a runner for half an hour. And a longer number only moves the red.
#
# So the publish proves the two things it can: that the feed was asked, and that a generation which can answer the
# ask is running. "Can answer" is not "is running" - measured the same night, the ask stood down for three runs,
# one a mark-only arrival that can never generate and two created BEFORE the release published, so neither could
# have read it. That test lives in feed-due-inflight.sh and is called here rather than copied.
#
# The arrival is proved by the generation, and the durable record is the document's own row: every row carries
# checkedAt and checkedSha256 from the read that wrote it.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)

PRODUCT=""; PLATFORM=""; VERSION=""; TAG=""
TIMEOUT=300; INTERVAL=20; ASK=0
FEED="https://datum-dl.pages.dev/versions.json"
DOC_FILE=""; RUNS_FILE=""; REL_FILE=""
REPO="${GITHUB_REPOSITORY:-}"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --product) PRODUCT="${2:-}"; shift 2 ;;
    --platform) PLATFORM="${2:-}"; shift 2 ;;
    --version) VERSION="${2:-}"; shift 2 ;;
    --tag) TAG="${2:-}"; shift 2 ;;
    --ask) ASK=1; shift ;;
    --timeout) TIMEOUT="${2:-}"; shift 2 ;;
    --interval) INTERVAL="${2:-}"; shift 2 ;;
    --feed) FEED="${2:-}"; shift 2 ;;
    --document) DOC_FILE="${2:-}"; shift 2 ;;
    --runs) RUNS_FILE="${2:-}"; shift 2 ;;
    --releases) REL_FILE="${2:-}"; shift 2 ;;
    --repo) REPO="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "usage: feed-ask-verify.sh --product P --platform OS --version V | --tag TAG [--ask] [--timeout S]" >&2; exit 2 ;;
  esac
done
if [ -z "$TAG" ] && { [ -z "$PRODUCT" ] || [ -z "$PLATFORM" ] || [ -z "$VERSION" ]; }; then
  echo "usage: feed-ask-verify.sh --product P --platform OS --version V | --tag TAG [--ask] [--timeout S]" >&2
  exit 2
fi
case "$TIMEOUT" in ''|*[!0-9]*) echo "usage: --timeout takes seconds" >&2; exit 2 ;; esac
case "$INTERVAL" in ''|*[!0-9]*) echo "usage: --interval takes seconds" >&2; exit 2 ;; esac

# tools/ci/lint-tool-absence.py: a tool whose failure is swallowed and whose output is read as a verdict must be
# asserted first. jq and gh are read as verdicts below; curl only when the document is fetched rather than given.
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq on this machine, so the feed's state was not measured" >&2; exit 3; }
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so the feed's state was not measured" >&2; exit 3; }
if [ -z "$DOC_FILE" ]; then
  command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so the feed document was not fetched" >&2; exit 3; }
fi

WHAT="${TAG:-$PRODUCT $PLATFORM $VERSION}"

# The version the document carries for the row this publish is about, or the row whose tag is TAG.
carried() { # $1 = document file
  if [ -n "$TAG" ]; then
    jq -r --arg t "$TAG" '[.products[]?.platforms? | to_entries[] | .value.tag] | map(select(. == $t)) | if length > 0 then .[0] else "" end' "$1" 2>/dev/null
  else
    jq -r --arg p "$PRODUCT" --arg o "$PLATFORM" '(.products[$p].platforms[$o].version // "")' "$1" 2>/dev/null
  fi
}
carried_any() { # for the sentence: what the row says instead
  if [ -n "$TAG" ]; then
    jq -r --arg t "$TAG" '[.products | to_entries[] | .key as $p | (.value.platforms // {}) | to_entries[] | "\($p)/\(.key)=\(.value.version // "?")"] | join(" ")' "$1" 2>/dev/null | cut -c1-120
  else
    jq -r --arg p "$PRODUCT" --arg o "$PLATFORM" '(.products[$p].platforms[$o].version // "nothing")' "$1" 2>/dev/null
  fi
}

if [ "$ASK" = "1" ]; then
  if gh workflow run feed-due.yml --ref main -R "$REPO" >/dev/null 2>&1; then
    echo "asked: feed-due.yml on main was dispatched to look at the mark"
  else
    # NOT a failure of the publish: the release event and the five-minute clock both ask again. But it is said,
    # because an ask that did not happen is the difference between "queued" and "nobody knows".
    echo "asked: feed-due.yml could NOT be dispatched - the mark still stands for the clock and the release event"
  fi
fi

start=$(date -u +%s)
while :; do
  if [ -n "$DOC_FILE" ]; then doc="$DOC_FILE"; else
    doc=$(mktemp); curl -A datum-ci -sS --max-time 20 "$FEED?cb=$(date +%s%N)" -o "$doc" 2>/dev/null || true
  fi
  if [ ! -s "$doc" ]; then
    echo "COULD-NOT-RUN: the feed document could not be read, so whether it carries $WHAT was not measured" >&2
    exit 3
  fi
  gen=$(jq -r '.generated // "unknown"' "$doc" 2>/dev/null)
  got=$(carried "$doc")
  # BY TAG, ANY HIT IS A HIT; BY VERSION, THE ROW MUST NAME THE VERSION. The first draft of this file tested only
  # that the row was non-empty, so a document naming 1.5.329 "carried" 1.5.335 and every fixture passed for the
  # wrong reason. A row that exists is not a row that carries this release.
  if { [ -n "$TAG" ] && [ -n "$got" ]; } || { [ -z "$TAG" ] && [ "$got" = "$VERSION" ]; }; then
    echo "CARRIES: the feed names $WHAT (document generated $gen)"
    exit 0
  fi

  if [ -n "$RUNS_FILE" ]; then runs=$(cat "$RUNS_FILE" 2>/dev/null); else
    runs=$(gh api "repos/$REPO/actions/workflows/downloads-page.yml/runs?per_page=10" 2>/dev/null || true)
  fi
  if [ -n "$REL_FILE" ]; then published=$(cat "$REL_FILE" 2>/dev/null); else
    published=$(gh api "repos/$REPO/releases?per_page=30" \
      --jq '[.[] | select(.draft == false) | .published_at] | map(select(. != null)) | max' 2>/dev/null || true)
  fi
  verdict=$(printf '%s' "${runs:-}" | bash "$HERE/feed-due-inflight.sh" --runs - --published "${published:-}" 2>/dev/null)
  vrc=$?
  case "$verdict" in
    stand-down*)
      echo "QUEUED: ${verdict#stand-down } can carry $WHAT - it is a generation that started after the newest release published ($published). The document ($gen) names $(carried_any "$doc"). The row is a downstream record: this publish proved the ask and the queue, and the generation proves the row."
      exit 0 ;;
    ask) ;;
    *)
      echo "COULD-NOT-RUN: the in-flight runs could not be read (feed-due-inflight exit $vrc), so whether a generation can carry $WHAT was not measured" >&2
      exit 3 ;;
  esac

  now=$(date -u +%s)
  if [ $(( now - start )) -ge "$TIMEOUT" ]; then
    echo "NOT QUEUED: after $(( now - start ))s nothing can carry $WHAT. The document (generated $gen) names $(carried_any "$doc") for it, and no generation created after the newest published release (${published:-unknown}) is in flight. The feed was asked; nothing picked it up, which is a red about the mark and not about the release."
    exit 1
  fi
  sleep "$INTERVAL"
done
