#!/usr/bin/env bash
# The QA variant: built from the same payload as the release, installed beside it, and asked the
# questions a screenshot cannot answer.
#
# The release APK is not made debuggable for our convenience. So the DOM numbers - the CSS width at
# 360, whether the settings panel scrolls, whether a sent message becomes a node - come from this
# variant, and every report says which binary each verdict came from.
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
# The repository root, captured before this script cd's into the unpacked copy. A tool called by a relative
# path after that cd resolves inside the copy, where it does not exist.
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="${SRC:-$PWD/lucid-android-src}"
OUT="${OUT:-$PWD/qa-evidence}"
PAYLOAD="${PAYLOAD:?set PAYLOAD to the payload tag the release was built from}"
ADB="${ADB:-adb}"
QA_PKG=com.aethon.lucid.qa
T0=$(date +%s)
elapsed() { echo "+$(( $(date +%s) - T0 ))s"; }
# Every adb call is capped: a hung screencap or install must fail in a minute, not hold the gate open
# for fifteen, which is how a gate stops being run.
adb_t() { timeout "${ADB_TIMEOUT:-90}" "$ADB" "$@"; }
FAILS=0
mkdir -p "$OUT"
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
# A download that did not arrive says nothing about the product. Before this, a rate-limited read of the
# release's own manifest was reported as "no manifest for $PAYLOAD" - a red about the release, caused by the
# network, and the reader had no way to tell the two apart. A red means the product is wrong; a fetch that
# failed means nobody knows yet, so it is its own ending with its own code and the fetch's own words.
not_measured() { echo "COULD-NOT-MEASURE: $*"; echo "RESULT: nothing was measured - this is the instrument, not LUCID"; exit 3; }
# A frame that came back empty is not a photograph of the app: absence of the gate's own input is a FAIL.
shot() {
  local sz
  adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null
  sz=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0)
  echo "  $(elapsed) shot $1.png ($sz bytes)"
  if [ "$sz" -lt 1000 ]; then fail "the screencap for $1 came back empty ($sz bytes), so there is no photograph of the app at that step"; fi
}

echo "=== 1. a copy of the wrapper, patched outside LUCID's tree"; elapsed
rm -rf "$OUT/src"
cp -a "$SRC" "$OUT/src"
python3 "$SRC/gate/qa-patch.py" "$OUT/src" || fail "the QA patch did not apply"
git -C "$PWD" status --short lucid-android-src | sed 's/^/  source tree: /'
[ -z "$(git -C "$PWD" status --porcelain lucid-android-src)" ] || fail "LUCID's own tree was modified by the gate; it must only ever be read"

echo "=== 2. the same web tree the release carries"; elapsed
MANIFEST_URL="https://github.com/$GITHUB_REPOSITORY/releases/download/$PAYLOAD/lucid-payload-manifest.json"
curl -fsSL --retry 6 --retry-all-errors -o /tmp/manifest.json "$MANIFEST_URL"
CURL_RC=$?
if [ "$CURL_RC" -ne 0 ]; then
  not_measured "the payload manifest could not be downloaded (curl exit $CURL_RC) from $MANIFEST_URL, so what this release carries was never read - a rate limit or an outage, not a missing manifest"
fi
# jq is read for facts below, so its absence is COULD-NOT-MEASURE with its own reason rather than a
# missing field: without this, a runner without jq reports "the manifest is not JSON", which is a true
# statement about the wrong thing.
command -v jq >/dev/null 2>&1 || not_measured "jq is not installed, so the manifest at $MANIFEST_URL was never read"
# A page that is not JSON is also not a manifest: an error page saved with a 200 is the same absence.
WEB_NAME=$(jq -r '.assets.web.name // empty' /tmp/manifest.json 2>/dev/null) \
  || not_measured "the manifest at $MANIFEST_URL is not JSON, so what this release carries was never read"
[ -n "$WEB_NAME" ] || not_measured "the manifest at $MANIFEST_URL has no assets.web.name, so there is no asset to fetch - the manifest was read and does not describe this payload"
WEB_SHA=$(jq -r '.assets.web.sha256' /tmp/manifest.json)
WEB_BUILD=$(jq -r '.web_build' /tmp/manifest.json)
WEB_URL="https://github.com/$GITHUB_REPOSITORY/releases/download/$PAYLOAD/$WEB_NAME"
curl -fsSL --retry 6 --retry-all-errors -o /tmp/web.tar.gz "$WEB_URL"
CURL_RC=$?
if [ "$CURL_RC" -ne 0 ]; then
  not_measured "the web asset $WEB_NAME could not be downloaded (curl exit $CURL_RC) from $WEB_URL, so the payload was never compared - a rate limit or an outage, not a missing asset"
fi
test "$(sha256sum /tmp/web.tar.gz | cut -d' ' -f1)" = "$WEB_SHA" || fail "the web payload is not the one the manifest names"
rm -rf "$OUT/src/android/app/src/main/assets/public" /tmp/wp
mkdir -p "$OUT/src/android/app/src/main/assets" /tmp/wp
tar xzf /tmp/web.tar.gz -C /tmp/wp
cp -a /tmp/wp "$OUT/src/android/app/src/main/assets/public"
echo "  payload $PAYLOAD carries web build $WEB_BUILD ($WEB_NAME)"

echo "=== 3. build the QA variant"; elapsed
cd "$OUT/src/android" || fail "no android project in the copy"
chmod +x gradlew
if ! ./gradlew --no-daemon -q assembleDebug > "$OUT/gradle.log" 2>&1; then
  echo "  gradle said:"; grep -E "error:|FAILURE|What went wrong" -A2 "$OUT/gradle.log" | head -20 | sed 's/^/  /'
  # A build that failed while resolving a dependency never compiled anything: the network took it down, and
  # calling that a product red blames the source for an outage. A compile error is still a red.
  if grep -qE "Could not (resolve|GET|HEAD|download)|Connection (timed out|reset)|Read timed out|UnknownHostException|Could not install" "$OUT/gradle.log"; then
    not_measured "gradle could not fetch what it needs to build ($(grep -oE 'Could not (resolve|GET|HEAD|download)[^\"]*|UnknownHostException[^\"]*' "$OUT/gradle.log" | head -1)), so nothing was compiled and nothing was measured - the network, not the source"
  fi
  fail "the QA variant did not build"
  echo "RESULT: the QA variant could not be built, so nothing was measured"
  exit 1
fi
# The APK path, found rather than assumed: the project has product flavours (direct, store), so a debug
# build lands under apk/<flavour>/debug/, not apk/debug/. Run 50481774584 built it and then reported "no
# debug APK was produced" while app-direct-debug.apk sat in the outputs - a path assumption read as a
# missing build.
# PRECONDITION, before any verdict: does this project produce flavours at all? A gate that assumes one
# shape and reports the other as a product fault has already cost two runs today. The shape is read from
# the tree, and the run says which shape it read.
FLAVOURS=$(ls -d "$OUT/src"/android/app/build/outputs/apk/*/ 2>/dev/null | sed 's#.*/apk/##; s#/$##' | tr '\n' ' ')
[ -n "$FLAVOURS" ] || FLAVOURS="(none - a plain debug build)"
echo "  build outputs: $FLAVOURS"
APK=$(ls "$OUT/src"/android/app/build/outputs/apk/*/debug/*.apk "$OUT/src"/android/app/build/outputs/apk/debug/*.apk 2>/dev/null | head -1)
[ -z "$APK" ] || echo "  the APK under test: ${APK#$OUT/src/android/}"
if [ -z "$APK" ]; then
  echo "  gradle succeeded but no APK is in app/build/outputs/apk/debug/:"
  find "$OUT/src/android/app/build/outputs" -name "*.apk" 2>/dev/null | head -5 | sed 's/^/  /'
  fail "no debug APK was produced"
  echo "RESULT: nothing was measured"; exit 1
fi
echo "  built $(basename "$APK") ($(stat -c%s "$APK") bytes)"
cd "$PWD" || true
# The two things aapt2 was asked here are asked of the device instead, after install: whether the
# package that is actually installed is the QA one, and whether it is debuggable (run-as only works on a
# debuggable package). aapt2 is not reliably on PATH inside this step, and a missing tool must not read
# as a wrong build - that is what turned two good runs red.
echo "  built $(basename "$APK") ($(stat -c%s "$APK") bytes)"
cd "$PWD" || true

echo "=== 4. install it beside the release build and open it"; elapsed
adb_t install -r "$APK" > "$OUT/install.txt" 2>&1 || true
grep -q Success "$OUT/install.txt" || { cat "$OUT/install.txt" | sed 's/^/  /'; fail "the QA variant did not install"; }
adb_t shell pm list packages 2>/dev/null | grep -q "^package:com.aethon.lucid.qa$" || fail "the installed package is not com.aethon.lucid.qa"
adb_t shell run-as com.aethon.lucid.qa id > /dev/null 2>&1 || fail "the QA package is not debuggable, so the WebView socket will not exist"
adb_t logcat -c 2>/dev/null
adb_t shell monkey -p "$QA_PKG" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
sleep 8
shot qa-01-launch
python3 "$SRC/gate/qa-probe.py" | tee "$OUT/probe-full.jsonl"
grep -q '"ok": false' "$OUT/probe-full.jsonl" && fail "a probe in the full pass reported ok:false"
shot qa-02-after-probe
# The origin the WebView presents and the sign-in sheet, in its own pass so a sheet that refuses before
# anything is typed is its own finding rather than a line in a larger probe. Both print the origin they
# saw, because the defect was the gap between the page's origin and the Bridge's.
echo "=== 4b. the origin the WebView presents, and the sign-in sheet"; elapsed
MODE=auth python3 "$SRC/gate/qa-probe.py" | tee "$OUT/probe-auth.jsonl"
grep -q '"ok": false' "$OUT/probe-auth.jsonl" && fail "the sign-in sheet refuses before anything is typed, or the sheet could not be opened"
shot qa-02c-auth
# and again with nothing focused, so the composer's ring can be told from a stuck one
"$ADB" exec-out screencap -p > "$OUT/qa-02b-composer-blurred.png" 2>/dev/null; echo "  shot qa-02b-composer-blurred.png"
# The composer's weight in both themes at this one width, focused and blurred, with the computed style
# printed beside each frame. A dark 412 frame against a light 360 frame moves theme and width at once and
# can answer neither question.
MODE=halo python3 "$SRC/gate/qa-probe.py" | tee "$OUT/probe-halo-412.jsonl"
grep -q '"ok": false' "$OUT/probe-halo-412.jsonl" && fail "a halo probe at 412 reported ok:false"

echo "=== 4d. a voice preview, tapped inside the app and decoded"; elapsed
# The claim this replaces: "the eight voices were proved against the worker" is a claim about the worker,
# and "the app calls the same endpoint" is a claim about a URL being reachable. What a person does is tap
# Preview and listen, so this taps the app's own button in its own settings sheet and reads the audio
# element's duration and how far it played, plus the bytes the app fetched. The QA variant, the same web
# tree, the same socket the probes above already opened.
adb_t shell am force-stop "$QA_PKG" > /dev/null 2>&1
adb_t shell monkey -p "$QA_PKG" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
sleep 6
# The socket has to be there before anything is driven. On run 50559181369 this step reported "no page target
# on http://127.0.0.1:9222, so nothing was driven" - the app had been restarted two lines above and its
# DevTools socket was not up yet. Waiting for it is the difference between an instrument that could not look
# and a verdict about the app.
# A socket that answers is not a page that exists. On run 50623441189 this loop passed - /json answered - and
# the step still reported "no page target", because the forward was still pointed at the pid the app had
# before the force-stop two lines above: the old socket answered with no page in it, and a page that is not
# there is not a page that failed to load. So the forward is rebuilt from the pid running now, every attempt,
# and the condition is a target of type page rather than a 200.
page_targets() {
  curl -sf http://127.0.0.1:9222/json/list 2>/dev/null | grep -c '"type": *"page"' || true
}
refwd() {
  local pid
  pid=$(adb_t shell pidof "$QA_PKG" 2>/dev/null | tr -d '\r\n ')
  [ -n "$pid" ] || return 1
  adb_t forward --remove tcp:9222 > /dev/null 2>&1
  adb_t forward tcp:9222 localabstract:webview_devtools_remote_"$pid" > /dev/null 2>&1
}
for i in $(seq 1 30); do
  refwd
  [ "$(page_targets)" -gt 0 ] && break
  sleep 2
done
echo "  devtools page targets: $(page_targets)"
if [ "$(page_targets)" -lt 1 ]; then
  echo "  the app is running as pid $(adb_t shell pidof "$QA_PKG" 2>/dev/null | tr -d '\r\n '), the forward is $(adb_t forward --list 2>/dev/null | tr -d '\r\n')"
fi
set +e
# By absolute path: this script has cd'd into the unpacked copy ($OUT/src/android) by this point, so a
# relative tools/release/voice-play.mjs resolved inside that copy and the step died with
# "Cannot find module .../qa-evidence/src/android/tools/release/voice-play.mjs" - which the case below
# then reported as "the voice preview did not play". A missing module is not a verdict on the app.
node "${REPO_ROOT:-$PWD}/tools/release/voice-play.mjs" --cdp http://127.0.0.1:9222 --out "$OUT/voice-play.png" --variant "$QA_PKG (debuggable QA variant, not the release APK)" > "$OUT/voice-play.txt" 2>&1
VP_RC=$?
set -e
sed 's/^/  /' "$OUT/voice-play.txt"
case "$VP_RC" in
  0) : ;;
  3) not_measured "the voice preview could not be driven (see voice-play.txt)" ;;
  *) fail "the voice preview did not play in the app (see voice-play.txt)" ;;
esac

echo "=== 5. the same app at 360px, measured"; elapsed
adb_t shell wm size 360x800; adb_t shell wm density 160; sleep 2
adb_t shell am force-stop "$QA_PKG"
adb_t shell monkey -p "$QA_PKG" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
sleep 8
shot qa-03-360
MODE=width python3 "$SRC/gate/qa-probe.py" | tee "$OUT/probe-360.jsonl"
grep -q '"ok": false' "$OUT/probe-360.jsonl" && fail "a probe in the 360 pass reported ok:false"
MODE=halo python3 "$SRC/gate/qa-probe.py" | tee "$OUT/probe-halo-360.jsonl"
grep -q '"ok": false' "$OUT/probe-halo-360.jsonl" && fail "a halo probe at 360 reported ok:false"
adb_t shell wm size reset; adb_t shell wm density reset

echo "=== 6. crashes"; elapsed
adb_t logcat -d > "$OUT/logcat.txt" 2>/dev/null
if grep -qE "FATAL EXCEPTION|ANR in $QA_PKG" "$OUT/logcat.txt"; then
  grep -nE "FATAL EXCEPTION|ANR in $QA_PKG" "$OUT/logcat.txt" | head -5 | sed 's/^/  /'
  fail "the log carries a crash or ANR for the QA variant"
else
  echo "  no FATAL EXCEPTION, no ANR in the log"
fi

echo "=== summary"; elapsed
if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS check(s) failed"; exit 1; fi
echo "RESULT: no check failed. These verdicts are the QA variant, not the release binary."
