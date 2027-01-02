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
  jq -n '{tagName:"lucid-desktop-v1.10.73",isDraft:true,body:"",assets:[
    {name:"LUCID.Setup.1.10.73.exe"},{name:"LUCID-1.10.73.AppImage"},{name:"LUCID_1.10.73_amd64.deb"},
    {name:"LUCID-1.10.73.dmg"},{name:"LUCID.Setup.1.10.73.exe.sha256"},{name:"LUCID-1.10.73.dmg.sha256"},
    {name:"build-identity-win.json"},{name:"build-identity-linux.json"},
    {name:"build-identity-linux-deb.json"},{name:"build-identity-mac.json"},
    {name:"LUCID-windows-unblock-1.10.73.txt"},{name:"LUCID-windows-unblock-1.10.73.cmd"},
    {name:"LUCID-macos-unblock-1.10.73.txt"},{name:"LUCID-macos-unblock-1.10.73.command"},
    {name:"LUCID-linux-unblock-1.10.73.txt"},{name:"LUCID-linux-unblock-1.10.73.sh"}]}' > "$1/release.json"
  for c in win linux linux-deb mac; do
    printf '{"product":"LUCID","container":"%s","build":"v77aa11b","version":"1.10.73","source_commit":"77aa11b0c1"}' "$c" > "$1/assets/build-identity-$c.json"
  done
  # ONE BYTE, NOT ZERO, and the .sha256 sidecars beside the installers. publish-platforms.sh reads an asset's
  # size to tell one a leg attached from one a leg created empty, and it asks for the digest files the mac and
  # windows legs declare - so an empty placeholder and a missing sidecar both make a platform look absent, and
  # the pass cases would refuse for a reason the fixture invented rather than for the release they describe.
  for a in LUCID.Setup.1.10.73.exe LUCID-1.10.73.AppImage LUCID_1.10.73_amd64.deb LUCID-1.10.73.dmg \
           LUCID.Setup.1.10.73.exe.sha256 LUCID-1.10.73.dmg.sha256; do printf 'x' > "$1/assets/$a"; done
  # THE UNBLOCK FILES ARE PART OF A RELEASE THAT MAY GO PUBLIC, so the passing fixtures carry them. Without
  # this every pass case below would be refused by the unblock check added on 2026-12-27, and the fixture
  # would be describing a release shape that can no longer ship. THEY CARRY THE VERSION FROM 2027-01-01: the
  # duplicate-name audit red eight unversioned names, so the fixture names the release it belongs to.
  for a in LUCID-windows-unblock-1.10.73.txt LUCID-windows-unblock-1.10.73.cmd LUCID-macos-unblock-1.10.73.txt \
           LUCID-macos-unblock-1.10.73.command LUCID-linux-unblock-1.10.73.txt LUCID-linux-unblock-1.10.73.sh; do
    echo "$a for LUCID 1.10.73" > "$1/assets/$a"
  done
  # THE RELEASE LIST THE REAL API WOULD SERVE. The version-forward guard pages the whole list through
  # `gh api --paginate ... --jq`, and without this every --apply case dies on a list that cannot be read - a
  # could-not-measure in the pass case, which proves nothing about publishing. One draft (this tag) and one
  # published release below it, so the guard compares against something real.
  jq -n '[{id:1001,tag_name:"lucid-desktop-v1.10.73",draft:true,published_at:null},
          {id:1002,tag_name:"lucid-desktop-v1.10.72",draft:false,published_at:"2026-12-20T08:00:00Z"}]' > "$1/releases.json"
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
  jq -n '{tagName:"forge-web-vvaacfd55",isDraft:true,body:"",assets:[
    {name:"forge-web-vvaacfd55.zip"},{name:"forge-web-vvaacfd55.tar.gz"},{name:"forge-web-vvaacfd55.json"}]}' > "$1/release.json"
  # THE WEB FAMILY CARRIES BOTH FILES IT DECLARES. products.json asks web for a zip and a tar.gz; a fixture that
  # ships only the zip declares web missing on its own release, and the publish then refuses for a gap the
  # fixture invented rather than for the layout the case is about.
  printf 'x' > "$1/assets/forge-web-vvaacfd55.tar.gz"
  jq -n '[{id:2001,tag_name:"forge-web-vvaacfd55",draft:true,published_at:null}]' > "$1/releases.json"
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
  jq 'del(.assets[] | select(.name=="LUCID-1.10.73.dmg" or .name=="LUCID-1.10.73.dmg.sha256"))' "$1/release.json" > /tmp/x && mv /tmp/x "$1/release.json"
  rm -f "$1/assets/LUCID-1.10.73.dmg" "$1/assets/LUCID-1.10.73.dmg.sha256"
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
  for a in LUCID-windows-unblock-1.10.73.txt LUCID-windows-unblock-1.10.73.cmd LUCID-macos-unblock-1.10.73.txt \
           LUCID-macos-unblock-1.10.73.command LUCID-linux-unblock-1.10.73.txt LUCID-linux-unblock-1.10.73.sh; do
    rm -f "/tmp/publish-gate-f15/assets/$a"
  done
  jq '.assets |= map(select(.name | test("unblock") | not))' /tmp/publish-gate-f15/release.json > /tmp/x \
    && mv /tmp/x /tmp/publish-gate-f15/release.json
  run /tmp/publish-gate-f15 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f15/draft)"; }

# THE OTHER HALF OF CASE 11, ASSERTED SEPARATELY. Same absent mac leg, same evidence, same --allow-missing - and a
# release that does not say what it carries. The exception says a leg may be missing; it does not say a release may
# go public without stating what is on it. promote-release.sh is asked directly because that is the reader that
# decides, and the answer must be a refusal that names the missing set: not a pass, and not a could-not-measure.
case16() { mkcancel /tmp/publish-gate-f16 900001 cancelled 900002 success
  FIX=/tmp/publish-gate-f16 PATH="$BIN:$PATH" ./promote-release.sh lucid-desktop-v1.10.73 --allow-missing mac; echo "   exit=$?"
  echo "   draft flag now: $(cat /tmp/publish-gate-f16/draft)"; }

# ---- the feed: the branch that decides whether a publish waits for a regeneration. Two cases, asserted.
feedcase() {  # $1 = dir, $2 = the runs the API already has, $3 = "dispatched" or "already-in-flight"
  mkfix "$1"
  printf '%s' "$2" > "$1/feed-runs.json"
  OUT=$(FIX="$1" PATH="$BIN:$PATH" ./publish-gate.sh --tag lucid-desktop-v1.10.73 --version 1.10.73 \
          --expect "$FIXTURE/expect.json" --apply 2>&1); rc=$?
  printf '%s\n' "$OUT" | grep -E 'feed state|regeneration|dispatched' | sed 's/^/   /'
  if printf '%s' "$OUT" | grep -q "feed state: $3"; then echo "   ASSERT feed state $3: PASS"; else echo "   ASSERT feed state $3: FAIL"; fi
  if [ "$3" = dispatched ]; then
    if printf '%s' "$OUT" | grep -q "dispatched the feed regeneration for lucid-desktop-v1.10.73"; then echo "   ASSERT it names the run it dispatched: PASS"; else echo "   ASSERT it names the run it dispatched: FAIL"; fi
    # AND THAT IT ASKED FOR A GENERATION. A dispatch without writer=1 marks the feed dirty and returns - a run that
    # looks dispatched and regenerates nothing, which is how a publish left three desktop rows naming the hashes of a
    # cancelled run on 2026-12-28. The fake records the arguments, so the assertion is about what was asked for.
    if [ -f "$1/feed-dispatch.args" ] && grep -q -- '-f writer=1' "$1/feed-dispatch.args"; then echo "   ASSERT the dispatch asks for a generation (writer=1): PASS"; else echo "   ASSERT the dispatch asks for a generation (writer=1): FAIL"; fi
  else
    if printf '%s' "$OUT" | grep -q "was not dispatched again"; then echo "   ASSERT it says why it did not dispatch: PASS"; else echo "   ASSERT it says why it did not dispatch: FAIL"; fi
  fi
  echo "   exit=$rc"
  echo "   draft flag now: $(cat "$1/draft")"
}
# NOTHING RUNNING: the publish dispatches the regeneration and names the run it created.
case17() { feedcase /tmp/publish-gate-f17 '[]' dispatched; }
# ALREADY RUNNING: the publish does not stack a second run behind a lane that takes about twenty-five minutes,
# and says so rather than going quiet. The run below is in progress and was created before this release existed.
case18() { feedcase /tmp/publish-gate-f18 '[{"databaseId":910001,"createdAt":"2026-12-27T08:00:00Z","status":"in_progress","conclusion":null,"event":"workflow_dispatch","url":"https://github.com/aethongroup/aethon-desktop/actions/runs/910001"}]' already-in-flight; }

# ---- ONE BUILD IS NOT ONE TREE. Step 6 compares each leg's source_commit, and that comparison is only worth
# having if the field names one fact on every leg. The case it exists for is a leg that packaged the same build
# from a different tree: same version, same container, same build id, a different source commit. The release must
# stay a draft. Planted rather than argued, because a check that only ever sees agreeing legs proves nothing.
case19() { mkfix /tmp/publish-gate-f19
  printf '{"product":"LUCID","container":"mac","build":"v77aa11b","version":"1.10.73","source_commit":"1a2b3c4d5e"}' > /tmp/publish-gate-f19/assets/build-identity-mac.json
  run /tmp/publish-gate-f19 --apply; echo "   draft flag now: $(cat /tmp/publish-gate-f19/draft)"; }

# ---- THE PRODUCT'S NUMBER, NOT ONLY THE FAMILY'S. A release that carries every leg of its family and none of its
# product's other declared platforms used to publish with a body that said nothing about it, which is how lucid sat at
# 1.10.189 on windows and linux and 1.10.188 on mac while three checks passed. The case is the pass fixture: lucid's
# desktop family is whole, and lucid the product declares android and mac-intel as well, so the body must say so.
case20() { mkfix /tmp/publish-gate-f20
  OUT=$(FIX=/tmp/publish-gate-f20 PATH="$BIN:$PATH" ./publish-gate.sh --tag lucid-desktop-v1.10.73 --version 1.10.73 \
        --expect "$FIXTURE/expect.json" --apply 2>&1); rc=$?
  printf '%s\n' "$OUT" | grep -E 'platforms:|PLATFORMS:' | sed 's/^/   /'
  if printf '%s' "$OUT" | grep -q "PLATFORMS: lucid is public on"; then echo "   ASSERT the last line carries the product's number: PASS"; else echo "   ASSERT the last line carries the product's number: FAIL"; fi
  BODY=$(cat /tmp/publish-gate-f20/body.txt 2>/dev/null || jq -r .body /tmp/publish-gate-f20/release.json 2>/dev/null)
  if printf '%s' "$BODY" | grep -q "Published on 4 of 5 declared platforms"; then echo "   ASSERT the body says 4 of 5: PASS"; else echo "   ASSERT the body says 4 of 5: FAIL"; fi
  if printf '%s' "$BODY" | grep -q "android"; then echo "   ASSERT the body names android as not carried: PASS"; else echo "   ASSERT the body names android as not carried: FAIL"; fi
  echo "   exit=$rc"
  echo "   draft flag now: $(cat /tmp/publish-gate-f20/draft)"
}
# ---- THE TWO EDGES THAT ARE NOT ABOUT A RELEASE AT ALL, asserted directly because a fixture cannot reach them
# without a second product's assets: a family no product claims must be could-not-run rather than a silence (a gate
# that cannot say what the product declares must not publish as though it were whole), and a single-platform product
# must say nothing at all ("1 of 1" on every android release is noise, and noise is how a warning stops being read).
case21() {
  OUT=$(python3 ./platforms-declared.py ./platforms.policy.json nosuchproduct-desktop 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$OUT" | grep -q "COULD-NOT-RUN"; then echo "   ASSERT an undeclared family is could-not-run: PASS"; else echo "   ASSERT an undeclared family is could-not-run: FAIL (rc=$rc)"; fi
  OUT=$(python3 ./platforms-declared.py ./platforms.policy.json alhayat-room-android 2>&1); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$OUT" | grep -q "^alhayat-room "; then echo "   ASSERT the longest product name wins (alhayat-room, not alhayat): PASS"; else echo "   ASSERT the longest product name wins: FAIL ($OUT)"; fi
  OUT=$(node ./release-body.mjs --platforms-line --product nur --declared android --carried android); rc=$?
  if [ -z "$OUT" ]; then echo "   ASSERT a single-platform product prints nothing: PASS"; else echo "   ASSERT a single-platform product prints nothing: FAIL ($OUT)"; fi
  OUT=$(node ./release-body.mjs --platforms-line --product lucid --declared "windows linux mac" --carried "windows linux mac"); rc=$?
  if [ -z "$OUT" ]; then echo "   ASSERT a whole product prints nothing: PASS"; else echo "   ASSERT a whole product prints nothing: FAIL ($OUT)"; fi
}

for n in "$@"; do echo "=== CASE $n"; "case$n"; echo; done
