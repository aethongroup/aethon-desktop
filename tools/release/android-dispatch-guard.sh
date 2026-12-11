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

read_published() {
  local url body
  url="${FEED%/}/version/${PRODUCT}/android"
  # One read, with the refresh hint the route honours, and no retry loop: a feed that does not answer is a
  # fact to refuse on, not something to wait out inside a guard.
  body=$(curl -fsS --max-time 20 "$url?refresh=1" 2>/dev/null) || return 1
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
  read_case() {
    local name="$1" body="$2" rc="$3" expect="$4" got out
    out=$(PATH="$STUB:$PATH" FAKE_FEED_BODY="$body" FAKE_FEED_RC="$rc" FEED=http://stub WANTED=2.2.30 bash -c '
      PRODUCT=sentrix
      '"$(declare -f read_published)"'
      v=$(read_published) || { echo "unreadable"; exit 1; }
      echo "$v"
    ' 2>&1); got=$?
    if [ "$expect" = "read" ] && { [ "$got" -ne 0 ] || [ "$out" != "$5" ]; }; then echo "self-test FAIL ($name): expected to read $5, got '$out' (exit $got)" >&2; fails=$((fails+1)); fi
    if [ "$expect" = "refuse" ] && [ "$got" -eq 0 ]; then echo "self-test FAIL ($name): expected a refusal, got '$out'" >&2; fails=$((fails+1)); fi
    printf '  %-28s %s\n' "$name" "$out"
  }
  echo 'the read:'
  read_case 'a feed that answers' '{"version":"2.2.29"}' 0 read 2.2.29
  read_case 'a feed with no version' '{"product":"sentrix"}' 0 refuse
  read_case 'a feed that fails' '' 22 refuse
  read_case 'a feed that answers junk' 'not json' 0 refuse
  rm -rf "$STUB"

  if [ "$fails" -ne 0 ]; then echo "self-test: $fails case(s) failed" >&2; exit 1; fi
  echo 'dispatch guard self-test: above passes; equal, below, a non-numeric version, an unreadable feed and a feed with no version each refuse'
  exit 0
fi

[ -n "$WANTED" ] || { echo "FAIL: the guard was not told which version this dispatch means to publish (--wanted)" >&2; exit 2; }
if [ -z "$PUBLISHED" ]; then
  PUBLISHED=$(read_published) || {
    echo "FAIL: the published $PRODUCT Android version could not be read from ${FEED%/}/version/$PRODUCT/android, so this dispatch cannot be checked against it - nothing is built" >&2
    exit 1; }
fi
[ -n "$PUBLISHED" ] || { echo "FAIL: the feed answered with no version, so this dispatch cannot be checked against what shipped - nothing is built" >&2; exit 1; }
judge "$WANTED" "$PUBLISHED"
