#!/usr/bin/env bash
# check-update-pointer.sh - does the update pointer on the Al-Hayat site name the build the release
# lane actually published?
#
# The defect this exists for, twice now: site/version.json named 2.7.4 while the lane and the download
# page had moved to 2.7.5. The pointer answered 200 with a well-formed body, every installed build
# compared itself with 2.7.4, concluded it was current, and was never offered the new version. Nothing
# reported it, because nothing was looking: the derivation lives in tools/publish-apk.sh in the site's
# repository, and the release workflow publishes without running it. A guard that only runs on one of
# two roads is the same guard-that-cannot-fail problem in a different shape.
#
# So this reads both sides from production, every time, and does not care which road published:
#   the lane    https://datum-dl.pages.dev/version/alhayat/android   (the feed, derived from the release)
#   the pointer https://alhayat-789.pages.dev/version.json           (what an installed app reads)
#
# Exit:
#   0  they agree, and the asset the pointer names hashes to the sha256 it promises
#   1  they disagree - the pointer is behind or ahead of the lane, or it names bytes it does not serve
#   3  one side could not be read, so nothing was compared (printed as NOT MEASURED, never as a pass)
#
#   LANE_URL=... POINTER_URL=... SITE_TREE=/path/to/bench-alhayat \
#     bash tools/android/check-update-pointer.sh
#
# SITE_TREE is the site's own repository. With it, the pointer the host serves is compared byte for byte
# with the pointer the commit carries - the comparison that catches a pointer published from a tree no
# commit carried. On 2026-12-14 the host served a version.json naming 2.7.6 / versionCode 20706 with a
# "pageId" field while commit a596cc6c carried 2.7.5, and every check that compared production with
# production was green: a pointer no commit carries cannot be seen from production alone.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }

# ---------------------------------------------------------------------------------------------------------
# --self-test: the two cases that decide whether this gate can still refuse.
#
# It runs the script against itself, with LANE_URL and POINTER_URL pointed at a local fixture server, so what is
# tested is the shipped code path rather than a copy of it.
#
#   1. A RETIRED LANE THAT NAMES A VERSION AND NO DIGEST PASSES, WITH THE SKIP PRINTED. That is the shape main
#      decided on 2026-12-23, and the shape that made this gate red for a day on a legitimate answer.
#   2. A LANE THAT NAMES NO VERSION AT ALL IS STILL NOT MEASURED AND STILL RED. If this case ever goes green the
#      check has stopped being able to refuse, which is worse than the red it replaced.
# ---------------------------------------------------------------------------------------------------------
if [ "${1:-}" = "--self-test" ]; then
  bad=0
  tmpd=$(mktemp -d)
  srv=
  trap 'rm -rf "$tmpd"; [ -n "$srv" ] && kill "$srv" 2>/dev/null' EXIT
  printf 'APK-FIXTURE-BYTES-0123456789' > "$tmpd/app.apk"
  sha=$(sha256sum "$tmpd/app.apk" | cut -d' ' -f1)
  size=$(wc -c < "$tmpd/app.apk" | tr -d ' ')
  port=$(python3 -c 'import socket
s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')
  cat > "$tmpd/pointer.json" <<JSON
{"versionName":"2.7.14","versionCode":20714,"apk":"http://127.0.0.1:$port/app.apk","sha256":"$sha","size":$size,"pageStamp":"2.7.14"}
JSON
  cat > "$tmpd/lane-retired.json" <<'JSON'
{"product":"alhayat","os":"android","version":"2.7.14","tag":"alhayat-android-v2.7.14","retired":true,"retired_of":"alhayat-room"}
JSON
  cat > "$tmpd/lane-noversion.json" <<'JSON'
{"product":"alhayat","os":"android","state":"retired","retired_of":"alhayat-room"}
JSON
  ( cd "$tmpd" && exec python3 -m http.server "$port" --bind 127.0.0.1 >/dev/null 2>&1 ) &
  srv=$!
  for _i in 1 2 3 4 5 6 7 8 9 10; do
    ${CURL:-curl} -fsS "http://127.0.0.1:$port/pointer.json" -o /dev/null 2>/dev/null && break
    sleep 0.3
  done

  outA=$(LANE_URL="http://127.0.0.1:$port/lane-retired.json" POINTER_URL="http://127.0.0.1:$port/pointer.json" bash "$0" 2>&1); rcA=$?
  if [ "$rcA" = 0 ] && printf '%s' "$outA" | grep -q "SKIPPED the digest, size and asset comparison"; then
    echo "PASS self-test: a retired lane that names a version and no digest passes, and the skip is printed"
  else
    echo "FAIL self-test: a retired lane that names a version and no digest should pass with the skip printed - exit $rcA"
    printf '%s\n' "$outA" | sed 's/^/    /'
    bad=1
  fi

  outB=$(LANE_URL="http://127.0.0.1:$port/lane-noversion.json" POINTER_URL="http://127.0.0.1:$port/pointer.json" bash "$0" 2>&1); rcB=$?
  if [ "$rcB" = 3 ] && printf '%s' "$outB" | grep -q "NOT MEASURED: the release lane"; then
    echo "PASS self-test: a lane that names no version at all is still NOT MEASURED and still red"
  else
    echo "FAIL self-test: a lane with no version must be NOT MEASURED and exit 3 - exit $rcB"
    printf '%s\n' "$outB" | sed 's/^/    /'
    bad=1
  fi

  echo "self-test: a retired lane is measured on the version it names, and a lane with no version still stops the run"
  exit "$bad"
fi

# Both addresses are the subject of this watch: which release lane it reads and which update pointer it
# holds it to. They used to default to ALHAYAT's live addresses, so a caller that named neither measured
# ALHAYAT and reported the agreement as its own - the same fault as the account control route. A caller
# that names neither now gets a refusal naming both, and the exit is 3 because nothing was compared.
for _addr in LANE_URL POINTER_URL; do
  if [ -z "${!_addr:-}" ]; then
    echo "COULD-NOT-RUN: $_addr is not set, so which address this watch compares was not established. Pass LANE_URL (the release lane row) and POINTER_URL (the update pointer), as the header shows." >&2
    exit 3
  fi
done
LANE_URL=${LANE_URL:-}; POINTER_URL=${POINTER_URL:-}
CURL=${CURL:-curl}

unmeasured() {  # unmeasured <what> <why>
  echo "NOT MEASURED: $1 could not be read ($2), so the pointer was not compared with it."
  echo "  A watch that cannot see is not a watch that says the site is fine."
  exit 3
}

fetch() {  # fetch <url> <outfile>; prints the http code, 000 on transport failure
  local code
  code=$($CURL -sSL -o "$2" -w '%{http_code}' --max-time 30 "$1" 2>/dev/null) || code=000
  printf '%s' "${code:-000}"
}

tmpd=$(mktemp -d) || { echo "NOT MEASURED: no temp directory, so nothing was fetched"; exit 3; }
trap 'rm -rf "$tmpd"' EXIT

code=$(fetch "$LANE_URL" "$tmpd/lane.json")
[ "$code" = "200" ] || unmeasured "the release lane ($LANE_URL)" "it answered ${code}"
code=$(fetch "$POINTER_URL" "$tmpd/pointer.json")
[ "$code" = "200" ] || unmeasured "the update pointer ($POINTER_URL)" "it answered ${code}"

# The pointer the host serves against the pointer a commit carries. Compared first, because a pointer
# that is in no commit is not a fact about a release at all.
SITE_TREE=${SITE_TREE:-}
if [ -z "$SITE_TREE" ]; then
  echo "SKIPPED: served-against-committed was not measured, because SITE_TREE is not set - this run cannot say whether the pointer the host serves is one a commit carries."
elif [ ! -s "$SITE_TREE/site/version.json" ]; then
  unmeasured "the site tree ($SITE_TREE)" "it carries no site/version.json, so there is nothing committed to compare the served pointer with"
elif ! cmp -s "$tmpd/pointer.json" "$SITE_TREE/site/version.json"; then
  echo "POINTER NOT FROM A COMMIT: $POINTER_URL serves bytes that $SITE_TREE/site/version.json does not carry."
  python3 - "$tmpd/pointer.json" "$SITE_TREE/site/version.json" <<'PYDIFF'
import json, sys
served = json.load(open(sys.argv[1]))
committed = json.load(open(sys.argv[2]))
for k in sorted(set(served) | set(committed)):
    if str(served.get(k)) != str(committed.get(k)):
        print("  %s: served %s, committed %s" % (k, json.dumps(served.get(k)), json.dumps(committed.get(k))))
PYDIFF
  echo "  A pointer the host serves and no commit carries is how a release lane's injected file outlives the tree it came from."
  exit 1
else
  echo "  served pointer == the pointer committed in $SITE_TREE/site/version.json"
fi

lane_version=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("version",""))' "$tmpd/lane.json" 2>/dev/null) || lane_version=""
lane_sha=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("sha256",""))' "$tmpd/lane.json" 2>/dev/null) || lane_sha=""
lane_size=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("size",""))' "$tmpd/lane.json" 2>/dev/null) || lane_size=""
lane_url=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("url",""))' "$tmpd/lane.json" 2>/dev/null) || lane_url=""

ptr_name=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("versionName",""))' "$tmpd/pointer.json" 2>/dev/null) || ptr_name=""
ptr_code=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("versionCode",""))' "$tmpd/pointer.json" 2>/dev/null) || ptr_code=""
ptr_sha=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("sha256",""))' "$tmpd/pointer.json" 2>/dev/null) || ptr_sha=""
ptr_size=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("size",""))' "$tmpd/pointer.json" 2>/dev/null) || ptr_size=""
ptr_apk=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("apk",""))' "$tmpd/pointer.json" 2>/dev/null) || ptr_apk=""
ptr_stamp=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("pageStamp",""))' "$tmpd/pointer.json" 2>/dev/null) || ptr_stamp=""

# A RETIRED LANE OWNS NO DOWNLOAD, AND THAT IS A DECISION RATHER THAN A HOLE. main's decision, 2026-12-23: a
# retired product's /version answer names its own version and tag and carries no file, size or digest. This gate
# used to require all three before it would measure, so from that day it measured nothing and went red saying the
# lane "could not be read" - measured 2026-12-24 on run 51648310194, where the lane answered
# {"version":"2.7.14","tag":"alhayat-android-v2.7.14","retired":true,"retired_of":"alhayat-room"} and the job
# stopped on a legitimate answer. A check that demands a field our own decision removed is refusing the decision,
# which is the same defect as a missing field read as a pass, pointed the other way.
#
# The version stays required. A lane that names no version is still NOT MEASURED and still red, and that case has
# its own planted test in --self-test, because a check that cannot refuse is not a check.
[ -n "$lane_version" ] \
  || unmeasured "the release lane ($LANE_URL)" "its body names no version"
lane_digest=1
if [ -z "$lane_sha" ] || [ -z "$lane_url" ]; then
  lane_digest=0
  echo "  SKIPPED the digest, size and asset comparison: the lane names no sha256 or url for this build, which is what a retired row answers because it owns no download. Compared on the version and the tag, which it does name."
fi
[ -n "$ptr_name" ] && [ -n "$ptr_sha" ] && [ -n "$ptr_apk" ] \
  || unmeasured "the update pointer ($POINTER_URL)" "its body names no versionName, sha256 or apk"

# The versionCode the app compares with. It is derived from the version name, the same way the
# publish path derives it, so a pointer whose two fields disagree is caught here rather than on a phone.
want_code=$(python3 - "$lane_version" <<'PY'
import sys
m = sys.argv[1].split('.')
print(int(m[0]) * 10000 + int(m[1]) * 100 + int(m[2]) if len(m) == 3 and all(p.isdigit() for p in m) else '')
PY
)

bad=0
say() { echo "  $*"; }
[ "$ptr_name" = "$lane_version" ] || { say "MISMATCH versionName: the pointer says $ptr_name, the lane published $lane_version"; bad=1; }
# The page stamp is what the update sheet compares with the page's own meta build before it trusts the
# download. A pointer without it cannot prove anything, so the sheet shows "a build that includes them is
# being built now; until it lands, open the courses in the web app" on every install - the pointer's
# silence rendered as a fact about the build. That shipped once; this is the check that notices.
[ -n "$ptr_stamp" ] || { say "MISSING pageStamp: the pointer names no page stamp, so the update sheet cannot prove the download is current and tells every install to leave the app"; bad=1; }
[ -z "$ptr_stamp" ] || [ "$ptr_stamp" = "$lane_version" ] || { say "MISMATCH pageStamp: the pointer says $ptr_stamp, the build published is $lane_version"; bad=1; }
if [ "$lane_digest" = 1 ]; then
  [ "$ptr_sha" = "$lane_sha" ] || { say "MISMATCH sha256: the pointer says $ptr_sha, the lane published $lane_sha"; bad=1; }
  [ "$ptr_size" = "$lane_size" ] || { say "MISMATCH size: the pointer says $ptr_size, the lane published $lane_size"; bad=1; }
fi
if [ -n "$want_code" ] && [ "$ptr_code" != "$want_code" ]; then
  say "MISMATCH versionCode: the pointer says $ptr_code, version $lane_version is $want_code"; bad=1
fi

if [ "$bad" = 1 ]; then
  echo "POINTER STALE: an installed build reads this pointer and is told there is nothing to update to."
  echo "  lane    $LANE_URL -> $lane_version, $lane_size bytes, sha256 $lane_sha"
  echo "  pointer $POINTER_URL -> $ptr_name (versionCode $ptr_code), $ptr_size bytes, sha256 $ptr_sha"
  echo "  Fix it by regenerating, never by hand: node tools/write-version-json.mjs --file site/version.json"
  echo "  in the site's repository, then deploy through tools/deploy-alhayat.sh."
  exit 1
fi

# The pointer is a promise about a file. Check the file, not just the JSON: a pointer whose asset has
# been replaced tells a phone to install something it did not verify.
code=$(fetch "$ptr_apk" "$tmpd/apk")
[ "$code" = "200" ] || { echo "POINTER NAMES AN ASSET THAT DOES NOT ANSWER: $ptr_apk answered $code"; exit 1; }
got=$(sha256sum "$tmpd/apk" | cut -d' ' -f1)
gotn=$(wc -c < "$tmpd/apk" | tr -d ' ')
[ "$got" = "$ptr_sha" ] || { echo "POINTER NAMES BYTES IT DOES NOT SERVE: it promises $ptr_sha and $ptr_apk hashes to $got"; exit 1; }
[ "$gotn" = "$ptr_size" ] || { echo "POINTER NAMES A SIZE IT DOES NOT SERVE: it promises $ptr_size bytes and $ptr_apk is $gotn"; exit 1; }

if [ "$lane_digest" = 1 ]; then
  echo "POINTER OK: $ptr_name (versionCode $ptr_code, pageStamp $ptr_stamp) is what the lane published, and the asset it names is $gotn bytes hashing to $got"
else
  echo "POINTER OK: $ptr_name (versionCode $ptr_code, pageStamp $ptr_stamp) is what the lane published; the lane names no digest, so the pointer's own asset is what was verified - $gotn bytes hashing to $got"
fi
echo "  an installed build at the previous version compares $((ptr_code - 1))-or-older with $ptr_code and is offered this update"
