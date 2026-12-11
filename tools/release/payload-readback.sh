#!/usr/bin/env bash
# payload-readback.sh - a release is published when every asset its manifest names reads back with
# the hash the manifest declares. Not when the upload returned, and not when the tag exists.
#
# Why: a release that is visible before its assets settle is a release another job can read half of.
# LUCID's v788 build died on "the android payload is not the one the manifest names" and the same
# three files hashed correctly minutes later - a read during the write. So this downloads every asset
# the manifest names and holds it to the manifest's own hash.
#
# Two ways this row could lie, both closed here:
#   1. A manifest that names no assets used to fall through the loop, set OK=1 and exit 0 - a green
#      tick over a release with nothing in it. It is now a failure naming the manifest.
#   2. An asset whose file is not there used to hash to an empty string and read as "not settled yet"
#      forever, with the reason on /dev/null. It is now printed with the reason it gave.
#
#   bash tools/release/payload-readback.sh <tag> <manifest-name> [--repo o/n] [--attempts N]
#   bash tools/release/payload-readback.sh --self-test      # plant the faults, watch it go red
#
# Exit: 0 every named asset read back with its declared hash; 1 a measured failure; 3 nothing measured
# (gh/jq/sha256sum absent, the manifest unreadable, the release unreachable). The codes are read from
# tools/gate/codes.json, never written here.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
. "$HERE/../gate/verdict.sh" || { echo "COULD-NOT-RUN: the gate exit codes could not be read, so this gate does not know what to exit with"; exit 3; }

readback() {  # readback <dir> <manifest-path> - prints one line per asset, returns 0 all match, 1 any not
  local dir=$1 mf=$2 key name want got ok=1 n=0
  for key in $(jq -r '.assets | keys[]' "$mf" 2>/dev/null); do
    n=$((n + 1))
    name=$(jq -r --arg k "$key" '.assets[$k].name' "$mf")
    want=$(jq -r --arg k "$key" '.assets[$k].sha256' "$mf")
    case "$want" in
      ''|null) echo "  $key: the manifest declares no sha256 for it, so nothing can be held to it"; ok=0; continue ;;
      *[!0-9a-fA-F]*) echo "  $key: the manifest's sha256 for it is not a hex digest ('$want')"; ok=0; continue ;;
    esac
    if [ ! -f "$dir/$name" ]; then
      echo "  $name: not on the release yet (the manifest names it, the download did not produce it)"
      ok=0; continue
    fi
    got=$(sha256sum "$dir/$name" 2>&1 | cut -d' ' -f1)
    if [ "$got" != "$want" ]; then
      echo "  $name: read $got, manifest says $want - not settled yet"
      ok=0
    else
      echo "  $name: $got matches the manifest"
    fi
  done
  READBACK_COUNT=$n
  [ "$n" -gt 0 ] || return 2   # nothing named: not a pass, not a retry
  [ "$ok" = 1 ]
}

self_test() {
  local d rc fails=0
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  printf 'hello\n' > "$d/a.bin"; printf 'world\n' > "$d/b.bin"
  A=$(sha256sum "$d/a.bin" | cut -d' ' -f1); B=$(sha256sum "$d/b.bin" | cut -d' ' -f1)
  jq -n --arg a "$A" --arg b "$B" '{assets:{one:{name:"a.bin",sha256:$a},two:{name:"b.bin",sha256:$b}}}' > "$d/good.json"
  readback "$d" "$d/good.json" >/dev/null; rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: two matching assets did not pass (rc=$rc)"; fails=$((fails+1)); }
  jq -n --arg a "$A" '{assets:{one:{name:"a.bin",sha256:$a},two:{name:"b.bin",sha256:"deadbeef"}}}' > "$d/bad.json"
  out=$(readback "$d" "$d/bad.json"); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a wrong hash passed (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'b.bin: read' || { echo "self-test FAILED: the wrong-hash line does not name the asset"; fails=$((fails+1)); }
  jq -n --arg a "$A" '{assets:{one:{name:"missing.bin",sha256:$a}}}' > "$d/gone.json"
  out=$(readback "$d" "$d/gone.json"); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: an asset that is not on the release passed (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'not on the release yet' || { echo "self-test FAILED: the absent-asset line does not say why"; fails=$((fails+1)); }
  jq -n '{assets:{}}' > "$d/empty.json"
  out=$(readback "$d" "$d/empty.json"); rc=$?
  [ $rc -eq 2 ] || { echo "self-test FAILED: a manifest naming no assets did not report 'nothing to read' (rc=$rc)"; fails=$((fails+1)); }
  # The count the PASS line reports. readback sets READBACK_COUNT to the number of assets it actually
  # hashed, and the sentence reads "($READBACK_COUNT of them)": a readback that hashed nothing and returned
  # 0 would print a PASS naming a number no file was read for.
  readback "$d" "$d/good.json" >/dev/null
  # defaulted-input-ok: an absent count compares unequal to 2 and the assertion FAILS naming <unset> - the empty default cannot make this pass, it is only the message's spelling.
  [ "${READBACK_COUNT:-}" = 2 ] || { echo "self-test FAILED: two assets were read and READBACK_COUNT is '${READBACK_COUNT:-<unset>}'"; fails=$((fails+1)); }
  readback "$d" "$d/gone.json" >/dev/null
  # defaulted-input-ok: same as above - absent compares unequal to 1 and the assertion fails, so the default cannot turn a missing count into a pass.
  [ "${READBACK_COUNT:-}" = 1 ] || { echo "self-test FAILED: one asset was read and READBACK_COUNT is '${READBACK_COUNT:-<unset>}'"; fails=$((fails+1)); }

  # The download path, end to end, against a gh that records what it was asked for. Without this the
  # self-test only ever handed readback() a directory it had filled itself, so the whole first half of the
  # script - download, retry, the PASS that follows them - was never exercised, and "it passed" said nothing
  # about whether a release is read at all.
  mkdir -p "$d/bin" "$d/fix"
  cat > "$d/bin/gh" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$STUB_CALLS"
if [ "${1:-} ${2:-}" = "release download" ]; then
  dir=""
  while [ $# -gt 0 ]; do case "$1" in --dir) dir=${2:-}; shift 2 ;; *) shift ;; esac; done
  [ -n "$dir" ] && [ -n "${STUB_FIXTURES:-}" ] && cp "$STUB_FIXTURES"/* "$dir"/ 2>/dev/null
fi
exit 0
STUB
  chmod +x "$d/bin/gh"
  cp "$d/a.bin" "$d/b.bin" "$d/fix/"
  cp "$d/good.json" "$d/fix/manifest.json"
  out=$(STUB_CALLS="$d/calls.log" STUB_FIXTURES="$d/fix" PATH="$d/bin:$PATH" bash "$0" selftest-tag manifest.json --repo o/n --attempts 1 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a release that downloads and matches did not pass (rc=$rc): $(printf '%s' "$out" | tail -1)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'PASS: every asset' || { echo "self-test FAILED: the passing run did not say PASS: $(printf '%s' "$out" | tail -1)"; fails=$((fails+1)); }
  grep -q 'release download' "$d/calls.log" 2>/dev/null || { echo "self-test FAILED: the passing run never asked gh to download the release"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '(2 of them)' || { echo "self-test FAILED: the PASS line does not report the two assets it read: $(printf '%s' "$out" | tail -1)"; fails=$((fails+1)); }
  # The other direction: the same run against a gh that downloads nothing must not reach PASS, or the PASS
  # would be about the manifest alone rather than about the bytes on the release.
  out2=$(STUB_CALLS="$d/calls2.log" STUB_FIXTURES="$d/nothing-here" PATH="$d/bin:$PATH" bash "$0" selftest-tag manifest.json --repo o/n --attempts 1 2>&1); rc2=$?
  [ $rc2 -ne 0 ] || { echo "self-test FAILED: a release that downloaded nothing passed anyway: $(printf '%s' "$out2" | tail -1)"; fails=$((fails+1)); }
  printf '%s' "$out2" | grep -q 'PASS: every asset' && { echo "self-test FAILED: a release that downloaded nothing printed PASS"; fails=$((fails+1)); }

  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: matching assets pass and the count is the number read, a wrong hash fails naming the asset, an absent asset fails saying why, an empty manifest is 'nothing to read' and never a pass, a real download through gh reaches PASS and a download that produced nothing does not"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }

TAG=${1:-}; MANIFEST=${2:-}
[ -n "$TAG" ] && [ -n "$MANIFEST" ] || { echo "usage: payload-readback.sh <tag> <manifest-name> [--repo o/n] [--attempts N]"; exit 2; }
shift 2
REPO=${GITHUB_REPOSITORY:-}; ATTEMPTS=6
while [ $# -gt 0 ]; do
  case $1 in
    --repo) REPO=$2; shift 2 ;;
    --attempts) ATTEMPTS=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "FAIL: no repo given and GITHUB_REPOSITORY is unset"; exit 2; }
for t in gh jq sha256sum; do
  command -v "$t" >/dev/null 2>&1 || gate_could_not_run "no $t here, so the release's assets cannot be read back and nothing about it was measured"
done

BACK=$(mktemp -d) || gate_could_not_run "no temp dir, so the assets cannot be downloaded and nothing was measured"
trap 'rm -rf "$BACK"' EXIT
i=1
read_manifest=0   # did this run ever get the manifest in its hands? If not, it measured nothing.
while [ "$i" -le "$ATTEMPTS" ]; do
  if ! gh release download "$TAG" --repo "$REPO" --pattern '*' --dir "$BACK" --clobber >"$BACK/.gh.log" 2>&1; then
    # gh's own words, not a summary of them: "could not be downloaded" is not a reason.
    echo "  attempt $i of $ATTEMPTS: the release could not be read: $(tail -1 "$BACK/.gh.log" 2>/dev/null)"
  elif [ ! -s "$BACK/$MANIFEST" ]; then
    echo "  attempt $i of $ATTEMPTS: the release downloaded but does not carry $MANIFEST, so there is nothing to hold its assets to"
  else
    read_manifest=1
    echo "--- attempt $i of $ATTEMPTS: $TAG / $MANIFEST"
    readback "$BACK" "$BACK/$MANIFEST"
    case $? in
      0) echo "PASS: every asset $MANIFEST names on $TAG reads back with the hash the manifest declares ($READBACK_COUNT of them)"; exit "$GATE_PASS" ;;
      2) gate_fail "$MANIFEST on $TAG names no assets, so a readback of this release would measure nothing - a release with an empty manifest is not published, it is empty" ;;
    esac
  fi
  i=$((i + 1))
  [ "$i" -le "$ATTEMPTS" ] && { echo "  retrying in 10s"; sleep 10; }
done
if [ "$read_manifest" = 0 ]; then
  gate_could_not_run "$TAG could not be read at all in $ATTEMPTS attempts - $MANIFEST never arrived, so not one of its assets was measured. This is the instrument, not a verdict on the release."
fi
gate_fail "assets $MANIFEST names on $TAG still do not match their declared hashes after $ATTEMPTS attempts, so the release is not readable as a whole"
