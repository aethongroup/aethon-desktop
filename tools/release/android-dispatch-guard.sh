#!/bin/bash
# The version a dispatch means to publish has to be above the one already published.
#
# Why this exists: ident-android.yml took vn_store/vn_full/vc_store/vc_full as workflow_dispatch inputs with
# defaults. GitHub's `default:` is a static literal, so a default cannot read the published version - it can
# only be a number somebody typed once. On 2026-12-11 those defaults said 2.2.18 and 2.2.19 while the
# published APK was 2.2.29: two cuts behind the product, in the one place an operator looks for the next
# number. A dispatch that trusted them would have tried to publish a downgrade.
#
# So the inputs have no defaults any more, and this refuses a dispatch that is not above what shipped. It
# refuses when it cannot read the published version too: a guard that passes because it could not check is
# the same fault wearing a green tick.
#
# The two refusals are not the same refusal, and they carry different codes. A dispatch that must not go out
# (equal, below, a version that is not numbers) exits 1: something was measured and it was wrong. A guard
# that could not read the feed at all exits 3 with a COULD NOT MEASURE line naming what happened - no curl
# here, the feed did not answer, the feed answered with no version. That distinction was missing until the
# tool-absence gate caught this script reading a version out of a curl it never checked was there, and it is
# the same one tools/gate/codes.json uses everywhere else.
#
# Usage:
#   android-dispatch-guard.sh --wanted 2.2.30 [--feed https://datum-dl.pages.dev] [--product sentrix]
#   android-dispatch-guard.sh --wanted 2.2.30 --published 2.2.29      # the comparison alone, no read
#   android-dispatch-guard.sh --self-test
set -u

PRODUCT=sentrix
FEED=https://datum-dl.pages.dev
WANTED=
PUBLISHED=

while [ $# -gt 0 ]; do
  case "$1" in
    --wanted) WANTED="${2:-}"; shift 2 ;;
    --published) PUBLISHED="${2:-}"; shift 2 ;;
    --feed) FEED="${2:-}"; shift 2 ;;
    --product) PRODUCT="${2:-}"; shift 2 ;;
    --self-test) SELFTEST=1; shift ;;
    *) echo "usage: android-dispatch-guard.sh --wanted V [--published V] [--feed URL] [--product P] | --self-test" >&2; exit 2 ;;
  esac
done

# A version is compared as numbers, segment by segment, and a version that is not numbers is refused rather
# than sorted as text: "2.2.9" > "2.2.29" alphabetically, which is the wrong answer in the one direction that
# matters.
compare() {
  python3 - "$1" "$2" <<'PY'
import sys
a, b = sys.argv[1], sys.argv[2]
def parts(v):
    out = []
    for seg in v.split('.'):
        n = ''.join(ch for ch in seg if ch.isdigit())
        if not n or n != seg:
            raise SystemExit('not a numeric version: ' + v)
        out.append(int(n))
    return out
try:
    A, B = parts(a), parts(b)
except SystemExit as e:
    print('notnumeric ' + str(e), end='')
    raise SystemExit(0)
for i in range(max(len(A), len(B))):
    x = A[i] if i < len(A) else 0
    y = B[i] if i < len(B) else 0
    if x != y:
        print('above' if x > y else 'below', end='')
        raise SystemExit(0)
print('equal', end='')
PY
}

read_published_feed() {
  local url body
  url="${FEED%/}/version/${PRODUCT}/android"
  # The tool first, then the read. A version read out of a command nobody checked was there is a number with
  # no provenance, which is what the tool-absence gate exists to catch.
  command -v curl >/dev/null 2>&1 || {
    echo "COULD NOT MEASURE: no curl here, so ${url} was not read and this dispatch cannot be checked against what shipped" >&2
    return 3; }
  # One read, with the refresh hint the route honours, and no retry loop: a feed that does not answer is a
  # fact to refuse on, not something to wait out inside a guard. The error is kept and printed, because "the
  # feed did not answer" and "the feed 404d" send a person to different places.
  # -L because the Pages host answers a redirect: without it curl returns the 302 and no body, and a feed that
  # redirects to itself reads as "the feed did not answer" - which sends a reader to the host instead of to the
  # redirect. Following it is still one read, and a redirect loop still ends in a timeout.
  if ! body=$(curl -fsSL --max-time 20 "$url?refresh=1" 2>&1); then
    echo "COULD NOT MEASURE: ${url} did not answer: $(printf '%s' "$body" | tr '\n' ' ' | cut -c1-200)" >&2
    return 3
  fi
  python3 - "$body" <<'PY'
import json, sys
try:
    d = json.loads(sys.argv[1])
except Exception:
    raise SystemExit(1)
v = d.get('version')
print(v if isinstance(v, str) and v else '')
raise SystemExit(0 if isinstance(v, str) and v else 1)
PY
}

# The published version, from the record the release itself wrote.
#
# This used to come from the feed route only, and on 2026-12-13 that stopped a build: datum-dl answered
# 429 on its daily allowance, the guard exited 3, and a dispatch that was perfectly legal never started.
# A downgrade guard that cannot run because a rate-limited Worker is down is not protecting anything - it
# is just stopping work. The GitHub releases API is the same fact from a source that does not sit behind
# that allowance: every publish writes a tag, so the highest tag IS what shipped.
#
# The feed is kept as a cross-check for when it answers, and as the fallback when the API cannot be read.
# A disagreement is printed and the API wins, because the tag is what the release actually is.
tag_prefix() {
  # The feed names this product by its package; the releases name it by the product. Only sentrix differs
  # today, and the map is here rather than at the call site so a second difference has one place to go.
  case "$PRODUCT" in
    sentrix) echo ident ;;
    *) echo "$PRODUCT" ;;
  esac
}

read_published_api() {
  command -v gh >/dev/null 2>&1 || { echo "COULD NOT MEASURE: no gh here, so the release tags were not read" >&2; return 3; }
  [ -n "${GITHUB_REPOSITORY:-}" ] || { echo "COULD NOT MEASURE: GITHUB_REPOSITORY is not set, so which repository's releases to read is unknown" >&2; return 3; }
  local pre tags best
  pre=$(tag_prefix)
  if ! tags=$(gh release list --repo "$GITHUB_REPOSITORY" --limit 200 --json tagName,isDraft \
      --jq '.[] | select(.isDraft | not) | .tagName' 2>&1); then
    echo "COULD NOT MEASURE: the release list could not be read: $(printf '%s' "$tags" | tr '\n' ' ' | cut -c1-200)" >&2
    return 3
  fi
  best=$(printf '%s\n' "$tags" | sed -n "s/^${pre}-android-v\([0-9][0-9.]*\)$/\1/p" | sort -V | tail -1)
  if [ -z "$best" ]; then
    echo "COULD NOT MEASURE: no published ${pre}-android-v* release tag was found, so what shipped is unknown" >&2
    return 3
  fi
  printf '%s' "$best"
}

read_published() {
  local api feed rc
  api=$(read_published_api); rc=$?
  if [ "$rc" -eq 0 ] && [ -n "$api" ]; then
    feed=$(read_published_feed 2>/dev/null) || feed=""
    if [ -n "$feed" ] && [ "$feed" != "$api" ]; then
      echo "NOTE: the release tag says $api and the feed says $feed; the tag is what shipped, so the tag is used" >&2
    fi
    printf '%s' "$api"
    return 0
  fi
  # The API could not answer. Fall back to the feed rather than refusing to build on a source that was only
  # ever a convenience.
  feed=$(read_published_feed); rc=$?
  [ "$rc" -eq 0 ] && printf '%s' "$feed"
  return "$rc"
}

judge() {
  local wanted="$1" published="$2" verdict
  verdict=$(compare "$wanted" "$published")
  case "$verdict" in
    above)
      echo "dispatch guard: $wanted is above the published $published, so this dispatch moves the product forward"
      return 0 ;;
    equal)
      echo "FAIL: this dispatch means to publish $wanted, and $published is already published - a cut at the version that shipped republishes it as a new build and cannot install over itself" >&2
      return 1 ;;
    below)
      echo "FAIL: this dispatch means to publish $wanted, and $published is already published - that is a downgrade, and the phones would be offered an older build as an update" >&2
      return 1 ;;
    notnumeric*)
      echo "FAIL: ${verdict#notnumeric } - the guard will not compare a version it cannot read as numbers" >&2
      return 1 ;;
    *)
      echo "FAIL: the comparison returned '$verdict', which is not an answer the guard understands" >&2
      return 1 ;;
  esac
}

if [ -n "${SELFTEST:-}" ]; then
  fails=0
  check() {
    local name="$1" want="$2" pub="$3" expect="$4" out rc
    out=$(judge "$want" "$pub" 2>&1); rc=$?
    if [ "$expect" = "pass" ] && [ "$rc" -ne 0 ]; then echo "self-test FAIL ($name): expected pass, got: $out" >&2; fails=$((fails+1)); fi
    if [ "$expect" = "refuse" ] && [ "$rc" -eq 0 ]; then echo "self-test FAIL ($name): expected refusal, got: $out" >&2; fails=$((fails+1)); fi
    printf '  %-28s %s\n' "$name" "$(printf '%s' "$out" | head -1)"
  }
  echo 'comparison:'
  check 'above the published'   2.2.30 2.2.29 pass
  check 'equal to the published' 2.2.29 2.2.29 refuse
  check 'below the published'   2.2.19 2.2.29 refuse
  check 'numeric, not alphabetic' 2.2.9 2.2.29 refuse
  check 'not a version at all'  2.2.x  2.2.29 refuse

  # The read itself, against a stubbed feed: a body with a version, a body without one, and a feed that does
  # not answer. A guard that cannot read the published version must refuse, not pass.
  STUB=$(mktemp -d)
  cat > "$STUB/curl" <<'STUBEOF'
#!/bin/bash
printf '%s' "${FAKE_FEED_BODY:-}"
exit "${FAKE_FEED_RC:-0}"
STUBEOF
  chmod +x "$STUB/curl"
  # A fake gh as well, so the feed cases keep testing the feed. Without it the API path runs first and every
  # case would pass for the wrong reason - "GITHUB_REPOSITORY is not set" instead of "the feed did not answer".
  cat > "$STUB/gh" <<'STUBEOF'
#!/bin/bash
if [ -n "${FAKE_TAGS:-}" ]; then printf '%s\n' "$FAKE_TAGS"; exit "${FAKE_TAGS_RC:-0}"; fi
echo "gh: not configured in this self-test" >&2
exit 1
STUBEOF
  chmod +x "$STUB/gh"
  api_case() {
    local name="$1" tags="$2" rc="$3" expect="$4" want="$5" got out
    out=$(PATH="$STUB:$PATH" FAKE_TAGS="$tags" FAKE_TAGS_RC="$rc" GITHUB_REPOSITORY=o/r FAKE_FEED_BODY="${FAKE_FEED_BODY-{\"version\":\"2.2.28\"}}" FEED=http://stub bash -c '
      PRODUCT=sentrix
      '"$(declare -f tag_prefix read_published_api read_published_feed read_published)"'
      v=$(read_published) || { echo "unreadable"; exit 1; }
      echo "$v"
    ' 2>/dev/null); got=$?
    if [ "$expect" = read ] && { [ "$got" -ne 0 ] || [ "$out" != "$want" ]; }; then echo "self-test FAIL ($name): expected $want, got '$out' (exit $got)" >&2; fails=$((fails+1)); fi
    if [ "$expect" = refuse ] && [ "$got" -eq 0 ]; then echo "self-test FAIL ($name): expected a refusal, got '$out'" >&2; fails=$((fails+1)); fi
    printf '  %-28s %s\n' "$name" "$out"
  }
  read_case() {
    local name="$1" body="$2" rc="$3" expect="$4" got out
    out=$(PATH="$STUB:$PATH" FAKE_FEED_BODY="$body" FAKE_FEED_RC="$rc" FEED=http://stub WANTED=2.2.30 bash -c '
      PRODUCT=sentrix
      '"$(declare -f read_published_feed)"'
      v=$(read_published_feed) || { echo "unreadable"; exit 1; }
      echo "$v"
    ' 2>&1); got=$?
    if [ "$expect" = "read" ] && { [ "$got" -ne 0 ] || [ "$out" != "$5" ]; }; then echo "self-test FAIL ($name): expected to read $5, got '$out' (exit $got)" >&2; fails=$((fails+1)); fi
    if [ "$expect" = "refuse" ] && [ "$got" -eq 0 ]; then echo "self-test FAIL ($name): expected a refusal, got '$out'" >&2; fails=$((fails+1)); fi
    printf '  %-28s %s\n' "$name" "$out"
  }
  echo 'the read, from the release tags:'
  api_case 'the highest tag wins' 'ident-android-v2.2.30
ident-android-v2.2.9
ident-android-store-v2.2.31
lucid-android-v9.9.9' 0 read 2.2.30
  api_case 'a store tag is not the channel' 'ident-android-store-v2.2.31' 0 read 2.2.28
  api_case 'the API fails, the feed answers' '' 1 read 2.2.28
  FAKE_FEED_BODY='' api_case 'both sources fail' '' 1 refuse ''
  echo 'the read, from the feed:'
  read_case 'a feed that answers' '{"version":"2.2.29"}' 0 read 2.2.29
  read_case 'a feed with no version' '{"product":"sentrix"}' 0 refuse
  read_case 'a feed that fails' '' 22 refuse
  read_case 'a feed that answers junk' 'not json' 0 refuse

  # The code is part of the answer. 1 is a dispatch that must not go out; 3 is a guard that could not
  # measure, and it has to be distinguishable in a log or it reads as a product refusal that never happened.
  code_case() {
    local name="$1" expect="$2" got out
    shift 2
    out=$(PATH="$STUB:$PATH" "$0" "$@" 2>&1); got=$?
    if [ "$got" -ne "$expect" ]; then echo "self-test FAIL ($name): wanted exit $expect, got $got: $out" >&2; fails=$((fails+1)); fi
    printf '  %-28s exit %s: %s\n' "$name" "$got" "$(printf '%s' "$out" | head -1 | cut -c1-90)"
  }
  echo 'the exit code:'
  FAKE_FEED_RC=22 code_case 'a feed that does not answer' 3 --wanted 2.2.30 --feed http://stub
  FAKE_FEED_BODY='{"product":"sentrix"}' code_case 'a feed with no version' 3 --wanted 2.2.30 --feed http://stub
  code_case 'a dispatch at the published version' 1 --wanted 2.2.29 --published 2.2.29
  code_case 'a dispatch above the published' 0 --wanted 2.2.30 --published 2.2.29
  rm -rf "$STUB"

  if [ "$fails" -ne 0 ]; then echo "self-test: $fails case(s) failed" >&2; exit 1; fi
  echo 'dispatch guard self-test: above passes; equal, below and a non-numeric version exit 1; an unreadable feed and a feed with no version exit 3 with COULD NOT MEASURE'
  exit 0
fi

[ -n "$WANTED" ] || { echo "FAIL: the guard was not told which version this dispatch means to publish (--wanted)" >&2; exit 2; }
if [ -z "$PUBLISHED" ]; then
  PUBLISHED=$(read_published)
  rc=$?
  if [ "$rc" -ne 0 ]; then
    # 3, not 1: nothing was measured, and the line above says which nothing. A 1 here would read as a
    # dispatch that was judged and refused, which is a different thing to whoever opens the log.
    [ "$rc" -eq 3 ] || echo "COULD NOT MEASURE: the published $PRODUCT Android version was not read from ${FEED%/}/version/$PRODUCT/android, so this dispatch cannot be checked against it - nothing is built" >&2
    exit 3
  fi
fi
[ -n "$PUBLISHED" ] || { echo "COULD NOT MEASURE: the feed answered with no version, so this dispatch cannot be checked against what shipped - nothing is built" >&2; exit 3; }
judge "$WANTED" "$PUBLISHED"
