#!/usr/bin/env bash
# published-bytes.sh - the asset a release serves is the build this run made, byte for byte.
#
# Why a digest and not a size: the same length with different bytes passes a size check, so a size check's
# output can say the opposite of the truth. LUCID's v788 build died on "the android payload is not the one
# the manifest names" and hashed correctly minutes later - a read during the write - so this waits for the
# asset to appear and then compares the served bytes against the digest this run built, from the file this
# run built, never from a message that claims it is right.
#
#   bash tools/release/published-bytes.sh --tag <tag> --asset <name> --want <sha256-or-file> \
#        [--version-code N] [--repo o/n] [--attempts N] [--aapt PATH]
#   bash tools/release/published-bytes.sh --self-test
#
# Exit, from tools/gate/codes.json: 0 the served bytes are this run's build; 1 measured - the asset is not
# on the release, or it is and its bytes or its versionCode disagree; 3 nothing was measured - gh absent,
# the release unreadable for the whole window, or no aapt2 to read the package with.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
. "$HERE/../gate/verdict.sh" || { echo "COULD-NOT-RUN: the gate exit codes could not be read, so this gate does not know what to exit with"; exit 3; }

# Asserted before anything reads a number out of them, self-test included: a check that reads a count
# from a tool it never looked for is a check whose failure is a silent zero.
command -v jq >/dev/null 2>&1 || gate_could_not_run "no jq here, so the release's asset list cannot be read and nothing was measured"
command -v sha256sum >/dev/null 2>&1 || gate_could_not_run "no sha256sum here, so no published byte can be compared and nothing was measured"

TAG=; ASSET=; WANT=; VC=; REPO=${GITHUB_REPOSITORY:-}; ATTEMPTS=30; AAPT=
SELFTEST=0
[ "${1:-}" = "--self-test" ] && SELFTEST=1
while [ $# -gt 0 ]; do
  case $1 in
    --tag) TAG=$2; shift 2 ;;
    --asset) ASSET=$2; shift 2 ;;
    --want) WANT=$2; shift 2 ;;
    --version-code) VC=$2; shift 2 ;;
    --repo) REPO=$2; shift 2 ;;
    --attempts) ATTEMPTS=$2; shift 2 ;;
    --aapt) AAPT=$2; shift 2 ;;
    --self-test) SELFTEST=1; shift ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done

self_test() {
  local d rc fails=0
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  printf 'built bytes\n' > "$d/$ASSET"; WANT_REAL=$(sha256sum "$d/$ASSET" | cut -d' ' -f1)
  printf 'other bytes\n' > "$d/other.bin"
  jq -n --arg n "$ASSET" --arg s "$WANT_REAL" '{assets:[{name:$n,size:12,digest:$s}]}' > "$d/rel.json"
  judge "$d/$ASSET" "$WANT_REAL" "$d/rel.json"; rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: the served bytes were not recognised as this run's build (rc=$rc)"; fails=$((fails+1)); }
  # The effect, not the return value. The PASS line reports SERVED_SHA and SERVED_SIZE, so those two must
  # be the digest and size of the bytes that were hashed: a judge that returned 0 and filled them from the
  # digest it was handed, or never filled them at all, passes every code check above and then prints
  # "sha256  - the bytes a gate reads are this run's build" with a hole where the evidence should be.
  want_size=$(stat -c%s "$d/$ASSET" 2>/dev/null || echo "?")
  [ "${SERVED_SHA:-}" = "$WANT_REAL" ] || { echo "self-test FAILED: judge passed and SERVED_SHA is '${SERVED_SHA:-<unset>}', not the digest of the bytes it hashed"; fails=$((fails+1)); }
  [ "${SERVED_SIZE:-}" = "$want_size" ] || { echo "self-test FAILED: judge passed and SERVED_SIZE is '${SERVED_SIZE:-<unset>}', not the $want_size bytes the release carries"; fails=$((fails+1)); }
  judge "$d/other.bin" "$WANT_REAL" "$d/rel.json" >/dev/null; rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a different file passed as the built bytes (rc=$rc)"; fails=$((fails+1)); }
  # The absent answer is the sentence the operator reads, not only the code: a release that does not carry
  # the asset has to say so, and an asset the release names but the download did not produce is a different
  # sentence again.
  jq -n '{assets:[]}' > "$d/empty.json"
  absent=$(judge "$d/$ASSET" "$WANT_REAL" "$d/empty.json" 2>&1); rc=$?
  [ $rc -eq 2 ] || { echo "self-test FAILED: a release without the asset did not report it absent (rc=$rc)"; fails=$((fails+1)); }
  case "$absent" in *"does not carry it"*) ;; *) echo "self-test FAILED: an absent asset was reported as '$absent', which does not say the release does not carry it"; fails=$((fails+1));; esac
  # A release whose size field describes bytes other than the ones it serves: the digest matches, so a
  # check that only hashed would pass, and the PASS line would report the release's number rather than the
  # one it measured.
  jq -n --arg n "$ASSET" --arg s "$WANT_REAL" '{assets:[{name:$n,size:999,digest:$s}]}' > "$d/wrongsize.json"
  wrongsize=$(judge "$d/$ASSET" "$WANT_REAL" "$d/wrongsize.json" 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a release whose size field is not the size of the bytes it serves passed (rc=$rc)"; fails=$((fails+1)); }
  case "$wrongsize" in *"declares 999 bytes"*) ;; *) echo "self-test FAILED: a wrong size was reported as '$wrongsize'"; fails=$((fails+1));; esac
  missing=$(judge "$d/not-downloaded.bin" "$WANT_REAL" "$d/rel.json" 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: an asset the release names but the download did not produce did not fail (rc=$rc)"; fails=$((fails+1)); }
  case "$missing" in *"did not produce it"*) ;; *) echo "self-test FAILED: a missing download was reported as '$missing', which does not say the download produced nothing"; fails=$((fails+1));; esac
  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: this run's bytes pass and the digest reported is the one hashed from them, another file of the same size fails naming both digests, a release without the asset says it does not carry it, and an asset that did not download says so in its own words"
  return 0
}

# judge <file-on-disk> <want-sha256> <release-json>: 0 same bytes, 1 different, 2 the asset is not there
judge() {
  local f=$1 want=$2 rel=$3 size
  size=$(jq -r --arg n "$ASSET" '.assets[]|select(.name==$n)|.size' "$rel" 2>/dev/null | head -1)
  case "$size" in ''|null) echo "  $ASSET: the release does not carry it"; return 2 ;; esac
  if [ ! -f "$f" ]; then echo "  $ASSET: the release says it is there at $size bytes, and the download did not produce it"; return 1; fi
  got=$(sha256sum "$f" | cut -d' ' -f1)
  got_size=$(stat -c%s "$f" 2>/dev/null || echo '?')
  if [ "$got" != "$want" ]; then
    echo "  $ASSET: the bytes at the release are not this run's build"; echo "    published: $got"; echo "    built:     $want"; return 1
  fi
  # The release's own size field is metadata about the asset, and metadata is not the bytes. Reporting it as
  # the served size would put a number in the PASS line that nothing measured: on 2026-12-11 this line read
  # the size out of the release and the digest out of the file, so the sentence mixed a claim with a
  # measurement. When the two disagree the asset the release describes is not the asset it serves.
  if [ "$got_size" != "$size" ]; then
    # Both numbers, named as what they are: a stale size field sends someone to the metadata, and a wrong
    # byte count sends them to the upload. "Sizes disagree" would send them to neither.
    echo "  $ASSET: the release declares $size bytes and the bytes it serves are $got_size"; return 1
  fi
  SERVED_SIZE=$got_size; SERVED_SHA=$got
  return 0
}

if [ "$SELFTEST" = 1 ]; then ASSET=probe.bin; self_test; exit $?; fi

[ -n "$TAG" ] && [ -n "$ASSET" ] && [ -n "$WANT" ] || { echo "usage: published-bytes.sh --tag T --asset A --want SHA|FILE [--version-code N] [--repo o/n] [--attempts N] [--aapt PATH]"; exit 2; }
[ -n "$REPO" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }
if [ -f "$WANT" ]; then WANT=$(cut -d' ' -f1 "$WANT"); fi
case "$WANT" in
  ''|*[!0-9a-fA-F]*) echo "FAIL: --want is not a sha256 ('$WANT'), so there is nothing to hold the published bytes to"; exit 2 ;;
esac
command -v gh >/dev/null 2>&1 || gate_could_not_run "no gh here, so the release could not be read and not one published byte was measured"

OUT=$(mktemp -d) || gate_could_not_run "no temp dir, so the published bytes could not be read"
trap 'rm -rf "$OUT"' EXIT
reachable=0
i=1
while [ "$i" -le "$ATTEMPTS" ]; do
  if gh release view "$TAG" --repo "$REPO" --json assets >"$OUT/rel.json" 2>"$OUT/gh.err"; then
    reachable=1
    judge "" "$WANT" "$OUT/rel.json" >/dev/null 2>&1
    if [ $? -ne 2 ]; then break; fi   # the asset is on the release; stop waiting
    echo "  waiting for $ASSET to appear on $TAG ($i/$ATTEMPTS)"
  else
    echo "  waiting for $TAG to be readable ($i/$ATTEMPTS): $(tail -1 "$OUT/gh.err" 2>/dev/null)"
  fi
  i=$((i + 1))
  [ "$i" -le "$ATTEMPTS" ] && sleep 10
done

if [ "$reachable" = 0 ]; then
  gate_could_not_run "$TAG could not be read in $ATTEMPTS attempts, so not one published byte was measured. This is the instrument, not a verdict on the release."
fi
judge "" "$WANT" "$OUT/rel.json" >/dev/null 2>&1; rc=$?
if [ $rc -eq 2 ]; then
  gate_fail "$ASSET never appeared on $TAG in $ATTEMPTS attempts, so the release does not carry this run's build at all"
fi

gh release download "$TAG" --repo "$REPO" --pattern "$ASSET" --dir "$OUT" --clobber >"$OUT/dl.log" 2>&1 \
  || gate_could_not_run "the release names $ASSET but gh could not download it: $(tail -1 "$OUT/dl.log") - nothing was measured"
judge "$OUT/$ASSET" "$WANT" "$OUT/rel.json"; rc=$?
[ $rc -eq 0 ] || gate_fail "$ASSET on $TAG is not the build this run made (published and built digests above)"

if [ -n "$VC" ]; then
  if [ -z "$AAPT" ]; then
    AAPT=$(ls "${ANDROID_HOME:-/nonexistent}"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
  fi
  [ -n "$AAPT" ] || gate_could_not_run "the bytes match, but there is no aapt2 here to read the published package's versionCode, so that part was not measured"
  got_vc=$("$AAPT" dump badging "$OUT/$ASSET" 2>"$OUT/aapt.err" | head -1 | sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p")
  case "$got_vc" in
    '') gate_could_not_run "aapt2 could not read a versionCode out of the published package: $(tail -1 "$OUT/aapt.err")" ;;
    "$VC") : ;;
    *) gate_fail "the published package declares versionCode $got_vc, and this run built $VC" ;;
  esac
  VC_SAID=", versionCode $got_vc"
fi
echo "PASS: $ASSET is on $TAG at ${SERVED_SIZE:-?} bytes, sha256 $SERVED_SHA${VC_SAID:-} - the bytes a gate reads are this run's build"
exit "$GATE_PASS"
