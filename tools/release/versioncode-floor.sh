#!/usr/bin/env bash
# versioncode-floor.sh - the versionCode this build carries has to be higher than the one already published,
# because Android refuses to install an update whose code is not higher. So the floor is read from the APK
# that is actually published, never typed in by whoever dispatches the run.
#
#   bash tools/release/versioncode-floor.sh --prefix lucid-android-v --version-code 10114 [--repo o/n] [--aapt PATH]
#   bash tools/release/versioncode-floor.sh --self-test
#
# Three endings, from tools/gate/codes.json:
#   0 this run's code is above the published floor, or there is no published release yet (and it says so)
#   1 measured: the code is not higher than the published one, both numbers printed
#   3 nothing measured: no gh/jq, the release list unreadable, the newest APK not downloadable, no aapt2, or a
#     package whose versionCode cannot be read. An absent instrument is not a failed update.
#
# Drafts are excluded from the floor: a draft for this very version would otherwise be read as "published",
# and a re-run would compare the build against its own earlier attempt.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
. "$HERE/../gate/verdict.sh" || { echo "COULD-NOT-RUN: the gate exit codes could not be read, so this gate does not know what to exit with"; exit 3; }

decide() {  # decide <wanted> <floor> : 0 above, 1 not above
  local want=$1 floor=$2
  [ "$want" -gt "$floor" ] && return 0
  return 1
}

self_test() {
  local fails=0
  decide 10114 10113 || { echo "self-test FAILED: 10114 was not counted above a floor of 10113"; fails=$((fails+1)); }
  decide 10113 10113 && { echo "self-test FAILED: 10113 was counted above a floor of 10113, so a re-run of the same version would ship"; fails=$((fails+1)); }
  decide 10113 10114 && { echo "self-test FAILED: a lower code was counted above a higher floor"; fails=$((fails+1)); }
  # THE CASE THAT BLOCKED A RELEASE: the newest tag has no release at all. Measured 2026-12-18 on
  # lucid-android-v1.10.72, a tag with no release, which this tool took as the newest published release and
  # then could not download an APK from - reporting the floor unreadable and stopping every LUCID Android
  # cut. The fixture is a fake gh: the top tag answers "release not found", the next one hands over an APK,
  # and the floor has to come from the second.
  local T; T=$(mktemp -d)
  cat > "$T/gh" <<'FAKE'
#!/usr/bin/env bash
case "$1 $2" in
  "api "*matching-refs*)
    printf '[[{"ref":"refs/tags/lucid-android-v1.0.11"},{"ref":"refs/tags/lucid-android-v1.0.10"}]]' ;;
  "api "*releases*)
    printf '[[]]' ;;
  "release download"*)
    case "$3" in
      lucid-android-v1.0.11) echo "release not found" >&2; exit 1 ;;
      *) printf 'fake-apk' > "$(echo "$@" | sed -n 's/.*--dir \([^ ]*\).*/\1/p')/LUCID-1.0.10-release.apk" ;;
    esac ;;
  *) exit 1 ;;
esac
FAKE
  chmod +x "$T/gh"
  cat > "$T/aapt2" <<'FAKE'
#!/usr/bin/env bash
echo "package: name='com.aethon.lucid' versionCode='20010' versionName='1.0.10'"
FAKE
  chmod +x "$T/aapt2"
  out=$(GH="$T/gh" GITHUB_REPOSITORY=aethongroup/aethon-desktop bash "$0" --prefix lucid-android-v --aapt "$T/aapt2" --print-floor 2>&1)
  if ! printf '%s' "$out" | grep -qx '20010'; then
    echo "self-test FAILED: a tag with no release above a real one gave floor '$(printf '%s' "$out" | tail -1)', not 20010"; fails=$((fails+1))
  elif ! printf '%s' "$out" | grep -q 'SKIPPED: the tag lucid-android-v1.0.11 names no release'; then
    echo "self-test FAILED: the tag with no release was skipped but never named"; fails=$((fails+1))
  fi
  rm -rf "$T"
  [ $fails -gt 0 ] && { echo "self-test FAILED: $fails case(s)"; return 1; }
  echo "self-test passed: a higher code passes, an equal code fails, a lower code fails, and a tag with no release is named and stepped over"
  return 0
}
if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

PREFIX=; WANT=; REPO=${GITHUB_REPOSITORY:-}; AAPT=; PRINT_FLOOR=0
while [ $# -gt 0 ]; do
  case $1 in
    --print-floor) PRINT_FLOOR=1; shift ;;
    --prefix) PREFIX=$2; shift 2 ;;
    --version-code) WANT=$2; shift 2 ;;
    --repo) REPO=$2; shift 2 ;;
    --aapt) AAPT=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
# --print-floor asks a different question - "what is the floor" rather than "does mine clear it" - so it
# needs no --version-code. Without this line the new mode was unreachable: it exited 2 on its own usage.
if [ "$PRINT_FLOOR" != "1" ]; then
  [ -n "$PREFIX" ] && [ -n "$WANT" ] || { echo "usage: versioncode-floor.sh --prefix <tag-prefix> --version-code N [--repo o/n] [--aapt PATH]  |  --print-floor --prefix <tag-prefix> [--repo o/n] [--aapt PATH]"; exit 2; }
else
  [ -n "$PREFIX" ] || { echo "usage: versioncode-floor.sh --print-floor --prefix <tag-prefix> [--repo o/n] [--aapt PATH]"; exit 2; }
  WANT=0
fi
case "$WANT" in ''|*[!0-9]*) echo "FAIL: --version-code '$WANT' is not a number, so there is nothing to compare with the floor"; exit 2 ;; esac
[ -n "$REPO" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }
GH=${GH:-gh}
command -v "$GH" >/dev/null 2>&1 || gate_could_not_run "no gh here, so the published floor cannot be read and nothing was measured"
command -v jq >/dev/null 2>&1 || gate_could_not_run "no jq here, so the release list cannot be read and nothing was measured"

T=$(mktemp -d) || gate_could_not_run "no temp dir, so the published floor cannot be read"
trap 'rm -rf "$T"' EXIT

# Found through the tag refs, not through a page of the releases list. `gh release list --limit 200
# --exclude-drafts` fetches 200 releases and drops the drafts out of those 200, so the newest 30 being
# drafts (they are, on 11 Dec) pushes the published tags further down the page every day; once the
# published ones fall past it this row says "no published $PREFIX release exists yet" and PASSES without
# comparing anything. A tag exists once a release is published, so the refs answer the question asked.
"$GH" api "repos/$REPO/git/matching-refs/tags/${PREFIX}" --paginate --slurp > "$T/refs.json" 2>"$T/gh.err" \
  || gate_could_not_run "the tag refs could not be read, so the versionCode floor is unknown and this run measured nothing: $(tail -1 "$T/gh.err")"
jq -r 'add | .[].ref | ltrimstr("refs/tags/")' "$T/refs.json" > "$T/tags.txt" 2>"$T/jq.err" \
  || gate_could_not_run "the tag refs came back in a shape this cannot read, so the floor is unknown: $(tail -1 "$T/jq.err")"
# A draft release creates its tag when it is created, so a tag ref alone cannot tell a published release
# from a draft: run 48930969746 refused 1.10.19 as "not higher than the published 20019 on
# lucid-android-v1.10.19" where the only 1.10.19 was the draft the failed run before it had just made. The
# header above says drafts are excluded, and until now nothing excluded them. The drafts are read here and
# dropped by name; a list that cannot be read is a could-not-measure, because then a draft and a published
# release look the same again.
"$GH" api "repos/$REPO/releases?per_page=100" --paginate --slurp > "$T/releases.json" 2>"$T/rel.err" \
  || gate_could_not_run "the release list could not be read, so a draft cannot be told from a published release and the floor is unknown: $(tail -1 "$T/rel.err")"
jq -r 'add | .[] | select(.draft) | .tag_name' "$T/releases.json" > "$T/drafts.txt" 2>"$T/reldraft.err" \
  || gate_could_not_run "the release list came back in a shape this cannot read, so drafts cannot be excluded: $(tail -1 "$T/reldraft.err")"
if [ -s "$T/drafts.txt" ]; then
  grep -v -x -F -f "$T/drafts.txt" "$T/tags.txt" > "$T/tags-published.txt" || true
  if [ "$PRINT_FLOOR" = "1" ]; then echo "drafts excluded from the floor: $(tr '\n' ' ' < "$T/drafts.txt")" >&2; else echo "drafts excluded from the floor: $(tr '\n' ' ' < "$T/drafts.txt")"; fi
else
  cp "$T/tags.txt" "$T/tags-published.txt"
fi
mapfile -t CANDS < <(grep -E "^${PREFIX}[0-9]" "$T/tags-published.txt" | sort -V -r || true)
TAG=""
if [ "${#CANDS[@]}" -gt 0 ]; then
  # A TAG IS NOT A RELEASE. Measured 2026-12-18: lucid-android-v1.10.72 is a tag with no release at all,
  # so this tool took it as the newest published release and then could not download an APK from it -
  # "release not found" - and reported the floor as unreadable, which would have blocked every LUCID
  # Android cut from here on. A tag that names no artifact is a finding about the release list, not a
  # reason to stop measuring: it is named here and the next tag down is read.
  for _c in "${CANDS[@]}"; do
    if "$GH" release download "$_c" --repo "$REPO" --pattern '*.apk' --dir "$T" --clobber >"$T/dl.log" 2>&1; then
      TAG="$_c"; break
    fi
    if grep -qiE 'release not found|HTTP 404|Not Found' "$T/dl.log"; then
      echo "SKIPPED: the tag $_c names no release, so it holds no APK to read a versionCode from. A spent number with no artifact is a finding about the release list, not a floor." >&2
      continue
    fi
    gate_could_not_run "the newest published release $_c names an APK and gh could not download it: $(tail -1 "$T/dl.log")"
  done
  [ -n "$TAG" ] || gate_could_not_run "none of the ${#CANDS[@]} tag(s) under $PREFIX has a release with a downloadable APK, so the floor was not read and nothing was measured"
fi
if [ -z "$TAG" ]; then
  if [ "$PRINT_FLOOR" = "1" ]; then printf '0\n'; echo "no published $PREFIX release exists yet, so the floor is 0" >&2; exit "$GATE_PASS"; fi
  echo "PASS: no published $PREFIX release exists yet, so there is no versionCode floor for $WANT to clear - nothing to compare, and this says so rather than passing quietly"
  exit "$GATE_PASS"
fi
if [ "$PRINT_FLOOR" = "1" ]; then echo "newest published release: $TAG" >&2; else echo "newest published release: $TAG"; fi

APK=$(ls "$T"/*.apk 2>/dev/null | head -1 || true)
[ -n "$APK" ] || gate_fail "the newest published release $TAG carries no APK, so there is no versionCode to read - the release itself is incomplete"
if [ -z "$AAPT" ]; then
  AAPT=$(ls "${ANDROID_HOME:-/nonexistent}"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
fi
# A step that runs before the toolchain is set up still needs this number, and a runner can carry aapt2 on
# PATH without ANDROID_HOME pointing at build-tools. Ask PATH second rather than reporting "no aapt2".
if [ -z "$AAPT" ]; then AAPT=$(command -v aapt2 2>/dev/null || true); fi
[ -n "$AAPT" ] || gate_could_not_run "there is no aapt2 here to read $TAG's versionCode, so the floor is unknown and nothing was measured"
[ -x "$AAPT" ] || gate_could_not_run "the aapt2 at $AAPT is not executable, so $TAG's versionCode could not be read and nothing was measured"
FLOOR=$("$AAPT" dump badging "$APK" 2>"$T/aapt.err" | head -1 | sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p")
case "$FLOOR" in
  '') gate_could_not_run "aapt2 could not read a versionCode out of $TAG's APK: $(tail -1 "$T/aapt.err")" ;;
esac
# --print-floor: the number, for a caller that must DERIVE a code rather than judge one. The desktop cut
# builds a draft APK for a version whose APK is already published, and a draft that cannot install over the
# app on the phone is not a test - its versionCode has to clear the published one too. It asks here rather
# than re-deriving 20000 + patch, so the number it uses is the one read out of the published APK.
if [ "$PRINT_FLOOR" = "1" ]; then
  printf '%s\n' "$FLOOR"
  exit "$GATE_PASS"
fi
echo "published versionCode: $FLOOR; this run carries $WANT"
decide "$WANT" "$FLOOR" || gate_fail "versionCode $WANT is not higher than the published $FLOOR on $TAG, so the update would refuse to install over the app on his phone"
echo "PASS: versionCode $WANT is above the published $FLOOR on $TAG"
exit "$GATE_PASS"
