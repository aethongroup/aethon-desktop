#!/usr/bin/env bash
# Fixture proof for publish-gate.sh: a fake gh that answers from a directory, six cases, the verdict and
# the draft flag after each. Case 1 and 2 are the pass; 3 to 6 are the four ways a release must not go out.
set -u
cd "$(dirname "$0")"
FIXTURE="$PWD/publish-gate.fixture"
BIN=$(mktemp -d); cp "$FIXTURE/gh" "$BIN/gh"; chmod +x "$BIN/gh"
trap 'rm -rf "$BIN"' EXIT
mkfix() {
  rm -rf "$1"; mkdir -p "$1/assets"; echo true > "$1/draft"
  jq -n '{tagName:"lucid-desktop-v1.10.73",isDraft:true,assets:[
    {name:"LUCID.Setup.1.10.73.exe"},{name:"LUCID-1.10.73.AppImage"},{name:"LUCID_1.10.73_amd64.deb"},
    {name:"LUCID-1.10.73.dmg"},{name:"build-identity-win.json"},{name:"build-identity-linux.json"},
    {name:"build-identity-linux-deb.json"},{name:"build-identity-mac.json"}]}' > "$1/release.json"
  for c in win linux linux-deb mac; do
    printf '{"product":"LUCID","container":"%s","build":"v77aa11b","version":"1.10.73","source_commit":"77aa11b0c1"}' "$c" > "$1/assets/build-identity-$c.json"
  done
  for a in LUCID.Setup.1.10.73.exe LUCID-1.10.73.AppImage LUCID_1.10.73_amd64.deb LUCID-1.10.73.dmg; do : > "$1/assets/$a"; done
}
run() { FIX="$1" PATH="$BIN:$PATH" ./publish-gate.sh --tag lucid-desktop-v1.10.73 --version 1.10.73 --expect "$FIXTURE/expect.json" ${2:-}; echo "   exit=$?"; }
case1() { mkfix /tmp/publish-gate-f1; run /tmp/publish-gate-f1; }
case2() { run /tmp/publish-gate-f1 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f1/draft)"; }
case3() { mkfix /tmp/publish-gate-f3; rm /tmp/publish-gate-f3/assets/LUCID_1.10.73_amd64.deb
  jq 'del(.assets[] | select(.name=="LUCID_1.10.73_amd64.deb"))' /tmp/publish-gate-f3/release.json > /tmp/x && mv /tmp/x /tmp/publish-gate-f3/release.json
  run /tmp/publish-gate-f3 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f3/draft)"; }
case4() { mkfix /tmp/publish-gate-f4
  printf '{"product":"LUCID","container":"win","build":"v66bb22a","version":"1.10.72","source_commit":"66bb22a9d0"}' > /tmp/publish-gate-f4/assets/build-identity-win.json
  run /tmp/publish-gate-f4 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f4/draft)"; }
case5() { mkfix /tmp/publish-gate-f5
  printf '{"product":"LUCID","container":"mac","build":"v99cc33d","version":"1.10.73","source_commit":"99cc33d4e5"}' > /tmp/publish-gate-f5/assets/build-identity-mac.json
  run /tmp/publish-gate-f5 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f5/draft)"; }
case6() { mkfix /tmp/publish-gate-f6; echo false > /tmp/publish-gate-f6/draft; run /tmp/publish-gate-f6 --apply; }
for n in "$@"; do echo "=== CASE $n"; "case$n"; echo; done
