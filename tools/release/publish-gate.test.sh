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
    {name:"build-identity-linux-deb.json"},{name:"build-identity-mac.json"},
    {name:"LUCID-windows-unblock.txt"},{name:"LUCID-windows-unblock.cmd"},
    {name:"LUCID-macos-unblock.txt"},{name:"LUCID-macos-unblock.command"},
    {name:"LUCID-linux-unblock.txt"},{name:"LUCID-linux-unblock.sh"}]}' > "$1/release.json"
  for c in win linux linux-deb mac; do
    printf '{"product":"LUCID","container":"%s","build":"v77aa11b","version":"1.10.73","source_commit":"77aa11b0c1"}' "$c" > "$1/assets/build-identity-$c.json"
  done
  for a in LUCID.Setup.1.10.73.exe LUCID-1.10.73.AppImage LUCID_1.10.73_amd64.deb LUCID-1.10.73.dmg; do : > "$1/assets/$a"; done
  # THE UNBLOCK FILES ARE PART OF A RELEASE THAT MAY GO PUBLIC, so the passing fixtures carry them. Without
  # this every pass case below would be refused by the unblock check added on 2026-12-27, and the fixture
  # would be describing a release shape that can no longer ship.
  for a in LUCID-windows-unblock.txt LUCID-windows-unblock.cmd LUCID-macos-unblock.txt \
           LUCID-macos-unblock.command LUCID-linux-unblock.txt LUCID-linux-unblock.sh; do
    echo "$a for LUCID 1.10.73" > "$1/assets/$a"
  done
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
mkfixweb() { # $1=dir $2=layout(root|public|noindex)
  rm -rf "$1"; mkdir -p "$1/assets"; echo true > "$1/draft"
  jq -n '{tagName:"forge-web-vvaacfd55",isDraft:true,assets:[
    {name:"forge-web-vvaacfd55.zip"},{name:"forge-web-vvaacfd55.json"}]}' > "$1/release.json"
  printf '{"product":"forge","container":"web","build":"forge-vvaacfd55","version":"1.0.45","source_commit":"4c96fa1994"}' > "$1/assets/forge-web-vvaacfd55.json"
  python3 - "$1/assets/forge-web-vvaacfd55.zip" "$2" <<'ZIP'
import json, sys, zipfile
path, layout = sys.argv[1], sys.argv[2]
pre = "public/" if layout == "public" else ""
with zipfile.ZipFile(path, "w") as z:
    z.writestr(pre + "index.html", "<html></html>")
    z.writestr(pre + "version.json", json.dumps({"product":"forge","build":"forge-vvaacfd55","version":"1.0.45"}))
    if layout == "noindex":
        z.writestr("index.html", "<html></html>")   # entry page at the root, version.json only under public/
        z.writestr("public/version.json", json.dumps({"product":"forge","build":"forge-vvaacfd55","version":"1.0.45"}))
ZIP
}
runweb() { FIX="$1" PATH="$BIN:$PATH" ./publish-gate.sh --tag forge-web-vvaacfd55 --version 1.0.45 --expect "$FIXTURE/expect-web.json" ${2:-}; echo "   exit=$?"; }
case7() { mkfixweb /tmp/publish-gate-f7 root; runweb /tmp/publish-gate-f7; }
case8() { mkfixweb /tmp/publish-gate-f8 public; runweb /tmp/publish-gate-f8 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f8/draft)"; }
case9() { mkfixweb /tmp/publish-gate-f9 noindex; runweb /tmp/publish-gate-f9 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f9/draft)"; }
case10() { # a "together" family whose assertions quietly leave out one leg
  mkfix /tmp/publish-gate-f10
  FIX=/tmp/publish-gate-f10 PATH="$BIN:$PATH" ./publish-gate.sh --tag lucid-desktop-v1.10.73 --version 1.10.73 \
    --expect "$FIXTURE/expect-mac-absent.json" --apply; echo "   exit=$?"
  echo "   draft flag now: $(cat /tmp/publish-gate-f10/draft)"
}
case6() { mkfix /tmp/publish-gate-f6; echo false > /tmp/publish-gate-f6/draft; run /tmp/publish-gate-f6 --apply; }
# ---- the mac-cancelled exception: a leg that RAN and was cancelled is excused only beside a mac leg that COMPLETED
mkcancel() {  # $1=dir $2=cancelled-run-id $3=cancelled-conclusion $4=prior-run-id $5=prior-conclusion
  mkfix "$1"
  jq 'del(.assets[] | select(.name=="LUCID-1.10.73.dmg"))' "$1/release.json" > /tmp/x && mv /tmp/x "$1/release.json"
  rm -f "$1/assets/LUCID-1.10.73.dmg"
  mkdir -p "$1/runs"
  printf '{"jobs":[{"name":"mac / mac","conclusion":"%s","started_at":"2026-12-27T08:32:15Z","completed_at":"2026-12-27T08:47:16Z"}]}' "$3" > "$1/runs/$2.json"
  if [ -n "${4:-}" ]; then
    printf '{"jobs":[{"name":"mac / mac","conclusion":"%s","started_at":"2026-12-27T07:52:00Z","completed_at":"2026-12-27T08:10:00Z"}]}' "$5" > "$1/runs/$4.json"
  fi
}
runcancel() { FIX="$1" PATH="$BIN:$PATH" ./publish-gate.sh --tag lucid-desktop-v1.10.73 --version 1.10.73 \
  --expect "$FIXTURE/expect.json" --mac-cancelled "$2" ${3:+--mac-prior-success "$3"} ${4:-}; echo "   exit=$?"; }
case11() { mkcancel /tmp/publish-gate-f11 900001 cancelled 900002 success
  runcancel /tmp/publish-gate-f11 900001 900002 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f11/draft)"; }
case12() { mkcancel /tmp/publish-gate-f12 900003 failure 900004 success
  runcancel /tmp/publish-gate-f12 900003 900004 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f12/draft)"; }
case13() { mkcancel /tmp/publish-gate-f13 900005 cancelled 900006 failure
  runcancel /tmp/publish-gate-f13 900005 900006 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f13/draft)"; }
case14() { mkcancel /tmp/publish-gate-f14 900007 cancelled ""
  runcancel /tmp/publish-gate-f14 900007 "" --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f14/draft)"; }

case15() { mkfix /tmp/publish-gate-f15
  # The release a person can download an installer from but cannot run: the files are there, the unblock is not.
  for a in LUCID-windows-unblock.txt LUCID-windows-unblock.cmd LUCID-macos-unblock.txt \
           LUCID-macos-unblock.command LUCID-linux-unblock.txt LUCID-linux-unblock.sh; do
    rm -f "/tmp/publish-gate-f15/assets/$a"
  done
  jq '.assets |= map(select(.name | test("unblock") | not))' /tmp/publish-gate-f15/release.json > /tmp/x \
    && mv /tmp/x /tmp/publish-gate-f15/release.json
  run /tmp/publish-gate-f15 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f15/draft)"; }

for n in "$@"; do echo "=== CASE $n"; "case$n"; echo; done
