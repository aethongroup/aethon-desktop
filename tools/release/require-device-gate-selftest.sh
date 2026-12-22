#!/usr/bin/env bash
# The device-gate requirement, against a stub gh: every case is a body a release could really carry.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
S="$HERE/require-device-gate.sh"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin"
cat > "$T/bin/gh" <<'GH'
#!/usr/bin/env bash
# gh release view TAG --json body --jq .body
[ "${1:-}" = "release" ] && [ "${2:-}" = "view" ] || { echo "unexpected call: $*" >&2; exit 1; }
[ "${STUB_FAIL:-}" = "1" ] && { echo "HTTP 502" >&2; exit 1; }
cat "$STUB_BODY"
GH
chmod +x "$T/bin/gh"
N=0; BAD=0
ok(){ N=$((N+1)); echo "ok   $*"; }
bad(){ N=$((N+1)); BAD=$((BAD+1)); echo "FAIL $*"; }
SHA=1293d6b45b7cb8dc6b823a01a3c5ddcb75efbab843461dd333f0908467733015
OTHER=7c804c3559060734394c4dffe164f03fc0f30b9d924877621cf43cea85778b94
run(){ # <label> <want-exit> <body> <must-appear> [STUB_FAIL]
  local label=$1 w=$2 body=$3 must=$4 fail=${5:-}
  printf '%s\n' "$body" > "$T/body"
  local out rc
  out=$(PATH="$T/bin:$PATH" STUB_BODY="$T/body" STUB_FAIL="$fail" bash "$S" lucid-android-v1.10.127 LUCID.apk "$SHA" 2>&1); rc=$?
  if [ "$rc" != "$w" ]; then bad "$label wanted exit $w, got $rc: $out"; return; fi
  case "$out" in *"$must"*) ok "$label (exit $rc)";; *) bad "$label exited $w without saying '$must': $out";; esac
}
run "a pass on these bytes publishes" 0 \
  "LUCID for Android 1.10.127.
device-gate: PASS run 5107 asset LUCID.apk sha256 $SHA at 2026-12-22T14:00:00Z" \
  "a device gate measured LUCID.apk"
run "no marker at all refuses and says the gate never reported" 1 \
  "LUCID for Android 1.10.127, built from payload x." "no device gate has reported"
run "a pass for another digest is a pass for another file" 1 \
  "device-gate: PASS run 5107 asset LUCID.apk sha256 $OTHER at 2026-12-22T14:00:00Z" "another file"
run "a NOT RUN marker refuses and is named, not skipped" 1 \
  "device-gate: NOT RUN run 5107 asset LUCID.apk sha256 $SHA" "no device gate passed"
run "a could-not-run marker refuses" 1 \
  "device-gate: COULD-NOT-RUN run 5107 asset LUCID.apk sha256 $SHA" "no device gate passed"
run "a pass for this digest beside an older failure still publishes" 0 \
  "device-gate: NOT RUN run 5000 asset LUCID.apk sha256 $SHA
device-gate: PASS run 5107 asset LUCID.apk sha256 $SHA at 2026-12-22T14:00:00Z" "a device gate measured"
run "a release that cannot be read is could-not-run, not a refusal" 3 "" "could not be read" 1
echo "require-device-gate selftest: $((N-BAD))/$N case(s) behaved"
[ "$BAD" = 0 ] || exit 1
