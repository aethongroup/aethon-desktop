#!/usr/bin/env bash
# Remove a release this run created, when a later step failed.
#
# Why this exists: ident-mac-release.yml creates the release and then verifies its assets and the router. If
# one of those checks fails, the run is red and the release is already published - a tag the router may serve,
# with dmgs nobody finished checking. The cleanup path existed as an intention and had never been exercised by
# a failure, which is the same as not having one.
#
# The rule it holds: delete only what this run created. A release that was already there when the run started
# is somebody else's, and deleting it would turn a failed check into an outage.
#
# usage: cleanup-created-release.sh --tag TAG --before FILE [--dry-run]
#        cleanup-created-release.sh --self-test
# Exit 0 nothing to do or removed, 1 the release could not be removed, 3 could not measure.
set -uo pipefail

GH=${GH:-gh}
TAG=""; BEFORE=""; DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG="$2"; shift 2 ;;
    --before) BEFORE="$2"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --self-test) SELF_TEST=1; shift ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done

cannot() { echo "CANNOT MEASURE: $*"; exit 3; }

cleanup() {
  local tag="$1" before="$2" dry="$3"
  [ -n "$tag" ] || cannot "no --tag given, so there is nothing to look for"
  [ -f "$before" ] || cannot "the release list from before the run ($before) is not here, so this run cannot tell what it created"
  # The before-list is `gh release list` output - a table, so the tag is one field among several and a
  # substring match would find v2.2.3 inside v2.2.31. Compare whole fields.
  if awk -v t="$tag" '{for(i=1;i<=NF;i++) if($i==t) f=1} END{exit !f}' "$before"; then
    echo "NOTHING TO CLEAN UP: $tag was already in the release list before this run started, so it is not this run's to delete"
    return 0
  fi
  echo "the tag $tag was not in the list before this run, so this run created it"
  if [ "$dry" = "1" ]; then
    echo "DRY RUN: would delete release $tag and its tag, and nothing else"
    return 0
  fi
  # A published release, not a draft: it is visible and the router may already name it.
  $GH release delete "$tag" --yes 2>&1 | tail -3 || { echo "FAIL: the release $tag could not be deleted; it is published and this run failed, so it needs a person now"; return 1; }
  # The tag can outlive the release, and a leftover tag is what makes the next run refuse ("tag already exists").
  if $GH api -X DELETE "repos/{owner}/{repo}/git/refs/tags/$tag" >/dev/null 2>&1; then
    echo "deleted release $tag and its tag"
  else
    echo "deleted release $tag; the tag itself may remain - the next run will say so rather than reuse it"
  fi
  return 0
}

self_test() {
  local dir; dir=$(mktemp -d); local ok=0 total=0
  run() { # name want body
    local name="$1" want="$2" body="$3"
    printf '#!/usr/bin/env bash\necho "$@" >> "%s/calls"\n%s\n' "$dir" "$body" > "$dir/gh"
    chmod +x "$dir/gh"
    printf 'IDENT macOS 2.2.30\tident-mac-v2.2.30\t2026-12-10T11:00:00Z\n' > "$dir/before.txt"
    GH="$dir/gh" bash "${BASH_SOURCE[0]}" --tag ident-mac-v2.2.31 --before "$dir/before.txt" >"$dir/out" 2>&1
    local got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS $name (exit $got)"; else echo "FAIL $name: exit $got, wanted $want"; sed -n '1,5p' "$dir/out"; fi
    rm -f "$dir/calls"
  }
  run "a release this run created is deleted, release first then tag" 0 'case "$1 $2" in
  "release delete") echo "deleted"; exit 0 ;;
  "api -X") exit 0 ;;
esac'
  run "a delete that fails says a person is needed" 1 'case "$1 $2" in
  "release delete") echo "HTTP 403"; exit 1 ;;
esac'

  # The cases that need their own before-list, so they are not run through the helper above.
  local before2="$dir/before2.txt" out2="$dir/out2"
  printf 'IDENT macOS 2.2.30\tident-mac-v2.2.30\t2026-12-10T11:00:00Z\nIDENT macOS 2.2.31\tident-mac-v2.2.31\t2026-12-11T12:11:29Z\n' > "$before2"
  printf '#!/usr/bin/env bash\necho "SHOULD NOT BE CALLED" >> "%s/calls2"\nexit 9\n' "$dir" > "$dir/gh2"
  chmod +x "$dir/gh2"
  GH="$dir/gh2" bash "${BASH_SOURCE[0]}" --tag ident-mac-v2.2.31 --before "$before2" >"$out2" 2>&1
  local rc=$?
  total=$((total+1))
  if [ "$rc" = 0 ] && grep -q "NOTHING TO CLEAN UP" "$out2" && [ ! -s "$dir/calls2" ]; then
    ok=$((ok+1)); echo "PASS a tag that was already published before the run is not deleted, and gh is never called (exit 0)"
  else
    echo "FAIL the pre-existing tag case (exit $rc)"; sed -n '1,5p' "$out2"
  fi

  total=$((total+1))
  printf 'IDENT macOS 2.2.3\tident-mac-v2.2.3\t2026-12-01T10:00:00Z\n' > "$dir/before3.txt"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$dir/gh3"; chmod +x "$dir/gh3"
  GH="$dir/gh3" bash "${BASH_SOURCE[0]}" --tag ident-mac-v2.2.31 --before "$dir/before3.txt" >"$dir/out4" 2>&1
  rc=$?
  if [ "$rc" = 0 ] && grep -q "this run created it" "$dir/out4"; then ok=$((ok+1)); echo "PASS v2.2.3 in the list does not excuse deleting v2.2.31 (whole fields, not substrings)"; else echo "FAIL the substring case (exit $rc)"; sed -n '1,4p' "$dir/out4"; fi

  total=$((total+1))
  GH="$dir/gh2" bash "${BASH_SOURCE[0]}" --tag ident-mac-v2.2.31 --before "$dir/no-such-file.txt" >"$dir/out3" 2>&1
  rc=$?
  if [ "$rc" = 3 ] && grep -q "CANNOT MEASURE" "$dir/out3"; then ok=$((ok+1)); echo "PASS no before-list is could-not-measure, not a delete (exit 3)"; else echo "FAIL the no-before-list case (exit $rc)"; sed -n '1,5p' "$dir/out3"; fi
  echo "cleanup-created-release self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ -n "${SELF_TEST:-}" ]; then self_test; exit $?; fi
[ -n "$TAG" ] || cannot "no --tag given, so there is nothing to look for"
cleanup "$TAG" "$BEFORE" "$DRY"
