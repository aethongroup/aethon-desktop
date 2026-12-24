#!/usr/bin/env bash
# Resolve a release by tag, including drafts, and never confuse "I could not look" with "it is not there".
#
# Why this exists: on 2026-12-19 two lanes lost a publish in one day to the same defect. PRISM's desktop
# leg created the draft prism-desktop-v1.0.146 and then could not find it (run 50484956807: "the release
# could not be found by name among the repository's releases, so nothing can be read back"), and LUCID's
# release-voice gate reported that no release, draft or published, carried its tag while the APK sat in a
# draft. Both were reading a listing a second after creating the release, and both treated the absence as
# proof the release did not exist.
#
# Three things were wrong and this script fixes all three:
#   1. GET /releases/tags/<tag> answers 404 for a draft. It is the fast path, not the only path.
#   2. The listing is eventually consistent: a release created a moment ago may not be in it yet. So the
#      listing is retried with backoff rather than read once.
#   3. A failed read is not an absent release. A 403, a 5xx or a timeout ends as could-not-run (exit 3),
#      never as "no such release" (exit 1), because the caller creates one on that answer.
#
#   tools/release/resolve-release.sh <tag> [<repo>]
#
# Prints one line:  id=<id> draft=<true|false> assets=<count>
# Exit: 0 found. 1 the tag is on no release after the wait. 3 could not read the API. 2 usage.
#
# Env: RESOLVE_TRIES (default 4), RESOLVE_DELAY (default 1 second, doubled each try). Four tries is
# about seven seconds: enough for a release created a moment ago to appear in the listing, short enough that
# an absent tag is an answer rather than a wait.
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so no case was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
# Answers whatever the case file says, and applies --jq like the real gh does.
# MODE: tag-200 | tag-404-list-draft | tag-404-late | nothing | broken
set -u
mode=$(cat "$STUB_MODE" 2>/dev/null || echo nothing)
jqexpr=""; prev=""
for a in "$@"; do [ "$prev" = "--jq" ] && jqexpr=$a; prev=$a; done
emit() { if [ -n "$jqexpr" ]; then printf '%s' "$1" | jq -r "$jqexpr"; else printf '%s\n' "$1"; fi; }
case "$*" in
  *"/releases/tags/"*)
    case "$mode" in
      tag-200) emit '{"id":4242,"tag_name":"v9","draft":true,"assets":[]}'; exit 0 ;;
      broken)  echo "HTTP 403: API rate limit exceeded" >&2; exit 1 ;;
      *)       echo "HTTP 404: Not Found" >&2; exit 1 ;;
    esac ;;
  *"/releases?per_page=100"*|*"/releases?page="*)
    n=$(cat "$STUB_LIST_CALLS" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$STUB_LIST_CALLS"
    case "$mode" in
      tag-404-list-draft) emit '[{"id":4243,"tag_name":"v9","draft":true,"assets":[{"name":"a.apk"}]}]'; exit 0 ;;
      tag-404-late) if [ "$n" -ge 2 ]; then emit '[{"id":4244,"tag_name":"v9","draft":true,"assets":[]}]'; else emit '[]'; fi; exit 0 ;;
      # A RELEASE ONE PAGE AWAY. The listing's first page does not name it and the paginated read does,
      # which is the shape measured on 2026-12-25: page 1 stopped at 20:16:51Z and the release created at
      # 22:26:33Z was on page 2. A reader that only ever reads page 1 calls that release absent.
      tag-404-page2) case " $* " in *" --paginate "*) emit '[{"id":4245,"tag_name":"v9","draft":true,"assets":[]}]' ;; *) emit '[]' ;; esac; exit 0 ;;
      broken) echo "HTTP 500: server error" >&2; exit 1 ;;
      *) emit '[]'; exit 0 ;;
    esac ;;
esac
echo "unexpected gh call: $*" >&2; exit 1
STUB
  chmod +x "$st/bin/gh"
  export PATH="$st/bin:$PATH" STUB_MODE="$st/mode" STUB_LIST_CALLS="$st/listcalls"
  export RESOLVE_TRIES=3 RESOLVE_DELAY=0
  fails=0
  run_case() { # <name> <mode> <want rc> <want text>
    printf '%s' "$2" > "$STUB_MODE"; echo 0 > "$STUB_LIST_CALLS"
    out=$(bash "$0" v9 owner/repo 2>&1); rc=$?
    if [ "$rc" = "$3" ] && printf '%s' "$out" | grep -qF "$4"; then echo "ok   $1"
    else echo "FAIL $1: rc=$rc (want $3), out=$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-160)"; fails=$((fails+1)); fi
  }
  run_case "the tag endpoint answers: the release is found without listing" tag-200 0 "id=4242 draft=true"
  run_case "the tag endpoint 404s and the listing carries the draft: found" tag-404-list-draft 0 "id=4243 draft=true assets=1"
  run_case "the release appears in the listing on a later try: found, not called absent" tag-404-late 0 "id=4244"
  run_case "the release is on a page past the first: the second read pages the listing and finds it" tag-404-page2 0 "id=4245"
  run_case "no release carries the tag: exit 1 and says so" nothing 1 "no release carries the tag"
  run_case "the API cannot be read: exit 3, never reported as absent" broken 3 "could not all be read"
  [ "$fails" = 0 ] || { echo "SELF-TEST FAILED: $fails case(s)"; exit 1; }
  echo "SELF-TEST PASSED: 6 case(s)"
  exit 0
fi

tag=${1:-}; repo=${2:-${GITHUB_REPOSITORY:-}}; deep=0
for a in "$@"; do [ "$a" = "--deep" ] && deep=1; done
if [ -z "$tag" ] || [ -z "$repo" ]; then
  echo "usage: resolve-release.sh <tag> [<repo>]" >&2; exit 2
fi
tries=${RESOLVE_TRIES:-4}; delay=${RESOLVE_DELAY:-1}
unreadable=0; n=0
while [ "$n" -lt "$tries" ]; do
  n=$((n+1))
  if out=$(gh api "repos/$repo/releases/tags/$tag" --jq '"id=\(.id) draft=\(.draft) assets=\(.assets|length)"' 2>/dev/null) && [ -n "$out" ]; then
    echo "$out"; exit 0
  fi
  # The tag endpoint 404s for a draft. A draft is exactly what a publish reads back, so the listing is
  # asked as well - the authenticated listing includes drafts.
  #
  # THE FIRST PAGE IS NOT THE HUNDRED NEWEST RELEASES, and this file said it was until 2026-12-25. Measured
  # that night in aethongroup/aethon-desktop: page 1 held releases created between 2026-12-03 and
  # 2026-12-24T20:16:51Z, and the release created at 22:26:33Z - the room's 1.5.177 desktop cut - was on
  # PAGE 2. So a single page-1 read reports "no release carries the tag" for a release that exists and is
  # one page away. The first try still reads page 1 because it is one call and answers most of the time;
  # every try after it pages the listing, so an absent tag costs one extra read rather than a wrong answer.
  paginate=""
  if [ "$deep" = 1 ] || [ "$n" -gt 1 ]; then paginate="--paginate"; fi
  if listed=$(gh api "repos/$repo/releases?per_page=100" $paginate \
        --jq "[.[] | select(.tag_name == \"$tag\")] | .[0] | if . == null then empty else \"id=\\(.id) draft=\\(.draft) assets=\\((.assets // []) | length)\" end" 2>/dev/null); then
    if [ -n "$listed" ]; then echo "$listed" | head -1; exit 0; fi
  else
    unreadable=1
  fi
  [ "$n" -lt "$tries" ] && sleep "$delay" && delay=$((delay*2))
done
if [ "$unreadable" = 1 ]; then
  echo "COULD-NOT-RUN: the releases of $repo could not all be read after $tries tries, so whether a release carries $tag is unknown - this is not a not-found" >&2
  exit 3
fi
echo "no release carries the tag $tag in $repo after $tries tries, so there is nothing to read back" >&2
exit 1
