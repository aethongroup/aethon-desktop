#!/bin/bash
# Build the Al-Hayat APK with Gradle, from the source in this directory.
#   AH_VERSION_NAME=2.6.1 AH_VERSION_CODE=17 AH_KEYSTORE_PATH=/path/ah.keystore \
#   AH_KEYSTORE_PASSWORD=... ./build-apk.sh
#
# This copy of the project lives in the public build repository because that is where the release
# and the tag live, and provenance is only provable when the tag, the asset and the identity
# inside the APK all name one commit in one repository.
#
# What this refuses: a page that is not the one it was asked to wrap. The 2.5 APK built at 01:32
# embedded the page from before the per-room key, so it joined one fixed room whose key sat in its
# own source. A build that does not say which page it carries is a build nobody can check.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
ASSETS="$HERE/app/src/main/assets"

# WHICH BUILD TYPE THIS CUTS, FROM ONE VALUE. release is what ships; harness is the artifact the device gate measures,
# because the devtools socket page-eval asks the page through exists only there (build.gradle: HARNESS=true) and the
# shipped bytes must never carry it. The task and the output path are derived from the same word, so a harness build
# cannot be mistaken for the shipped one by the step that reads its path.
AH_BUILD_TYPE="${AH_BUILD_TYPE:-release}"
case "$AH_BUILD_TYPE" in
  release) GRADLE_TASK=assembleRelease; APK_OUT="$HERE/app/build/outputs/apk/release/app-release.apk" ;;
  harness) GRADLE_TASK=assembleHarness; APK_OUT="$HERE/app/build/outputs/apk/harness/app-harness.apk" ;;
  *) echo "FAIL: AH_BUILD_TYPE='$AH_BUILD_TYPE' is neither release nor harness, and a build type nobody named is a package nobody can describe"; exit 1 ;;
esac
echo "build type: $AH_BUILD_TYPE (gradle task $GRADLE_TASK, artifact $APK_OUT)"

PAGE="$ASSETS/app.html"
[ -f "$PAGE" ] || { echo "FAIL: no page at $ASSETS/app.html - the publish run fetches it before this script runs"; exit 1; }

# EVERY SCRIPT THE PAGE CAN ASK FOR AT RUNTIME IS IN THE PACKAGE. The door froze on 1.5.36 because the page
# asked for content.js at runtime and the package carried only the scripts the document named - and the
# document had stopped naming it. This reads the page's own code for the scripts it mentions and refuses the
# build when one of them is neither inlined in the page nor sitting in assets. It runs here, before any APK
# exists, because it is the general shape of that fault and not one file's mistake.
python3 "$HERE/tools/asset-scripts.py" --page "$PAGE" --src "$(cd "$HERE/../alhayat-room/app" 2>/dev/null && pwd || echo "$HERE/../alhayat-room/app")" --assets "$ASSETS" \
  || { echo "FAIL: the packaged page can ask for a script the package does not carry"; exit 1; }

# THE PAGE MUST BE ABLE TO CLEAR THE STATUS BAR. env(safe-area-inset-top) is the display cutout, not the
# status bar: on a phone without a notch it is 0 and the top row sits under the bar. app.js defines
# window.__setInsets and MainActivity calls it on every layout change and again when the page finishes;
# styles.css takes max(env(), --native-sa-*). Both halves have to be in the composed page, and the committed
# snapshot under app/src/main/assets carries neither - measured 2026-12-22 - so a path that ships the
# snapshot ships a page whose top row sits under the bar, and nothing said so. This says so, before an APK
# exists. The proof that the page is right is a frame, not this reading: tools/android/inset-zero-proof.mjs.
python3 "$HERE/tools/page-insets.py" --page "$PAGE" \
  || { echo "FAIL: the packaged page cannot clear the status bar on a WebView that reports no inset"; exit 1; }

# The classroom page comes from THIS TREE, not from a host. It used to be fetched at build time from
# https://alhayat-789.pages.dev/ - the retired classroom host - so a product build depended on a retired app
# staying published, and closing that host on 2026-12-24 broke this build. It is vendored at
# alhayat-room/classroom/classroom.html with its provenance and sha256, and the copy is refused when it does
# not match the hash the tree records. The stamp is still read back out of the bytes.
CLASSROOM="$ASSETS/classroom.html"
# The classroom page comes from the override, or from tools/release/product-hosts.json, or the build stops.
# It used to default to the live page here, which the defaulted-inputs check refuses: a missing input that
# becomes a plausible production host is invisible to the run that then verifies it.
CLASSROOM_SRC="$(dirname "$0")/../alhayat-room/classroom/classroom.html"
CLASSROOM_SHA_FILE="$(dirname "$0")/../alhayat-room/classroom/classroom.html.sha256"
[ -f "$CLASSROOM_SRC" ] || { echo "FAIL: no classroom page at $CLASSROOM_SRC - it is vendored in this repository, not fetched from a host"; exit 1; }
WANT_SHA="$(tr -d ' \n' < "$CLASSROOM_SHA_FILE" 2>/dev/null || true)"
GOT_SHA="$(sha256sum "$CLASSROOM_SRC" | cut -d' ' -f1)"
[ -n "$WANT_SHA" ] && [ "$WANT_SHA" = "$GOT_SHA" ] \
  || { echo "FAIL: the vendored classroom page hashes to $GOT_SHA and its record says ${WANT_SHA:-nothing} - refusing to pack a file nobody vouched for"; exit 1; }
cp "$CLASSROOM_SRC" "$CLASSROOM"
[ -f "$CLASSROOM" ] || { echo "FAIL: no classroom page at $CLASSROOM"; exit 1; }
STAMP="$(grep -o 'alhayat-web-[0-9][0-9.]*' "$CLASSROOM" | sort -u | tail -1)"
case "$STAMP" in
  alhayat-web-2.*) ;;
  *) echo "FAIL: $CLASSROOM does not carry a classroom stamp (found: ${STAMP:-none})"; exit 1 ;;
esac
echo "classroom page: $STAMP, $(wc -c < "$CLASSROOM") bytes, sha256 $(sha256sum "$CLASSROOM" | cut -d' ' -f1)"


# The build's own identity, inside the APK. A tag is a claim about provenance that nobody checked
# until tools/release/verify-release-exact.sh read it back; this file is the artifact saying what
# it was built from, and the release step reads it out of the bytes it is about to publish.
# The page guards and the capability list come from one file, page-guards.py, so what the build refuses and what the
# package declares cannot drift apart. The list is written into build-identity.json, and the device gate asserts it
# against the bytes actually installed instead of grepping the payload for words somebody chose from reading this file.
# WHICH ROOM THIS PACKAGE TALKS TO. Production unless the caller says otherwise, and only https or loopback may be
# named: this is the switch that lets a device lane install a release build against a harness server instead of
# writing real accounts into the live room, and the same switch must not be able to send a shipped APK elsewhere.
# It is exported before the identity document is written, because that document records it: an artifact should say
# which room it points at in its own bytes.
AH_ROOM_BASE="${AH_ROOM_BASE:-https://alhayat-room.aethongroup.workers.dev/room/hayat}"
case "$AH_ROOM_BASE" in
  *[[:space:]]*) echo "FAIL: AH_ROOM_BASE contains whitespace - it is a base URL, not a sentence"; exit 1 ;;
  https://*) ;;
  http://127.0.0.1*) ;;
  *) echo "FAIL: AH_ROOM_BASE=$AH_ROOM_BASE is neither https nor 127.0.0.1 - a release artifact may not be pointed at an arbitrary host"; exit 1 ;;
esac
export AH_ROOM_BASE
echo "room base: $AH_ROOM_BASE"

CAPS="$(python3 "$HERE/page-guards.py" --page "$PAGE" --capabilities)" \
  || { echo "FAIL: could not read the capability list out of page-guards.py"; exit 1; }
python3 "$HERE/page-guards.py" --page "$PAGE"
read -r PAGE_VN PAGE_VC < <(python3 "$HERE/page-guards.py" --page "$PAGE" --version-from-page)
[ -n "$PAGE_VN" ] || { echo "FAIL: the page states no version"; exit 1; }

python3 - "$ASSETS/build-identity.json" "$PAGE" "$CAPS" "$PAGE_VN" "$PAGE_VC" <<'PY'
import datetime, hashlib, json, os, subprocess, sys
out, page, caps = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
page_vn, page_vc = sys.argv[4], sys.argv[5]
def env(key, fallback):
    v = (os.environ.get(key) or '').strip()
    return v or fallback
raw = open(page, 'rb').read()
try:
    commit = subprocess.check_output(['git', '-C', os.path.dirname(os.path.abspath(page)), 'rev-parse', 'HEAD']).decode().strip()
except Exception:
    commit = 'unknown'
# The version comes from the page this APK wraps, read by page-guards.py. A version passed in on a form can disagree
# with the page inside the package, and that is how a 2.5 build sat on a download row under a 2.6.14 installer; so the
# page's own stamp is the only source, and a page without one is refused rather than given a default.
version_name, version_code = page_vn, int(page_vc)
for var, derived in (('AH_VERSION_NAME', version_name), ('AH_VERSION_CODE', str(version_code))):
    asked = env(var, '')
    if asked and asked != derived:
        sys.exit('refusing to build: %s is %r and the page says %r. The page wins or the build stops'
                 % (var, asked, derived))
os.environ['AH_VERSION_NAME'] = version_name
os.environ['AH_VERSION_CODE'] = str(version_code)

ident = {
    # THE ROOM IS ITS OWN PRODUCT. This line was copied from alhayat-android-src/build-apk.sh and kept the
    # other product's key, so every room APK since 1.6.0 has said "product": "alhayat" inside its own build
    # document - two products claiming to be one, and a download page that could offer either (audit
    # 2026-12-21, the one PRODUCT-DISAGREES row in the fleet). Checked the fleet for the same copy: the only
    # other build-apk.sh with this constant is alhayat's own, where 'alhayat' is right.
    'product': 'alhayat-room',
    'commit': env('AH_COMMIT', commit),
    'versionName': version_name,
    'versionCode': version_code,
    'pageStamp': version_name,
    # The room web tree this package bundled, named in the same id space the site publishes: the room
    # host's /version/web.json carries build-id.py's derivation of alhayat-room/app, so the fleet reader
    # pairs build with build instead of stamp with stamp. A page that changed after the cut without a
    # version bump moves this id and not the stamp, which is the case the stamp cannot see. Absent on a
    # local build that has no room tree beside it, and then the reader falls back to the page stamp.
    **({'build': env('AH_WEB_BUILD', '')} if env('AH_WEB_BUILD', '') else {}),
    'workflow': env('GITHUB_WORKFLOW', 'local'),
    # WHERE THIS PACKAGE POINTS. A test cut against a harness server says so in its own bytes, so nobody has to
    # guess from the tag which room an artifact writes to.
    'roomBase': env('AH_ROOM_BASE', 'https://alhayat-room.aethongroup.workers.dev/room/hayat'),
    'payload': hashlib.sha256(raw).hexdigest(),
    'payloadBytes': len(raw),
    'runId': env('GITHUB_RUN_ID', 'local'),
    'builtAt': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'capabilities': caps,
}
json.dump(ident, open(out, 'w'), indent=1, sort_keys=True)
print('build identity: ' + json.dumps({k: v for k, v in ident.items() if k != 'capabilities'}, sort_keys=True))
print('declared capabilities: %d (%s)' % (len(caps), ', '.join(c['id'] for c in caps)))
print('embedded page: %d bytes sha256 %s' % (len(raw), ident['payload']))
PY

# assets/version.json: the one document the rest of the estate reads (tools/release/APK-IDENTITY-SCHEMA.md).
# build-identity.json above is this build's own record and is richer; version.json is the path every other
# product answers from, and this package was the one product in the estate with none. The served 1.5.58 was
# built at 01:10 on 21 Dec, before the publish workflow learned to write it, so a payload could move under a
# fixed version and nothing in the bytes could say so. It is written here, in the script every APK build goes
# through, so a cut and a local build produce the same document rather than one of them producing none.
#
# The five fields are the schema's, and the values are the ones this build already derived: the version from
# the page it wraps, the build id of the room web tree it bundled, the commit it was built from. `payload`
# is left to the tool's own rule (v + the commit's first seven) because that is what every other lane's
# document carries; the exact bytes of the page are named in build-identity.json's payload sha256.
ROOT="$(cd "$HERE/.." && pwd)"
DOC_COMMIT="${AH_COMMIT:-$(git -C "$ROOT" rev-parse HEAD 2>/dev/null || echo unknown)}"
if [ -n "${AH_WEB_BUILD:-}" ]; then
  python3 "$ROOT/tools/release/apk-version-doc.py" --product alhayat-room --version "$PAGE_VN" \
    --build "$AH_WEB_BUILD" --commit "$DOC_COMMIT" --version-code "$PAGE_VC" \
    --out "$ASSETS/version.json" \
    || { echo "FAIL: could not write assets/version.json"; exit 1; }
else
  python3 "$ROOT/tools/release/apk-version-doc.py" --product alhayat-room --version "$PAGE_VN" \
    --build "" --note "this build was not given a room web build id, so the package cannot name the payload it wrapped; a cut passes one in AH_WEB_BUILD." \
    --commit "$DOC_COMMIT" --version-code "$PAGE_VC" \
    --out "$ASSETS/version.json" \
    || { echo "FAIL: could not write assets/version.json"; exit 1; }
fi

# The same derivation the identity used, passed to gradle as properties. One source, two
# readers: if these ever disagree the build fails rather than picking one.
read -r AH_VC AH_VN <<VER
$("$ROOT/tools/apk-version.sh" "$PAGE")
VER
echo "gradle: -PahVersionCode=$AH_VC -PahVersionName=$AH_VN -PahRoomBase=$AH_ROOM_BASE"

cd "$HERE"
# ONE BOUNDED RETRY ON THE FETCH, AND ONLY ON A FETCH. Run 50642556595 died here on 2026-12-20 with
# "Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20" and nothing retried it, so the feed stayed a
# version behind with nobody to notice. The retry lives in tools/ci/fetch-retry.sh, which runs this once, and runs
# it once more ONLY when the failure names a fetch - printing the url and the attempt either way, and failing with
# that url when the second attempt fails too. A compile error or a refused guard is not retried.
bash "$HERE/../tools/ci/fetch-retry.sh" --name "the room APK build ($GRADLE_TASK)" -- \
  "${GRADLE:-gradle}" --no-daemon -q -PahVersionCode="$AH_VC" -PahVersionName="$AH_VN" -PahRoomBase="$AH_ROOM_BASE" "$GRADLE_TASK" "$@"

# THE ARTIFACT, NAMED WITH ITS BYTES. A run that installs a package has to be able to say which package it was, and
# the path it expected is printed here whether or not the file is there - so a wrong output path is a sentence, not a
# silent empty install.
[ -f "$APK_OUT" ] || { echo "FAIL: gradle finished $GRADLE_TASK and there is no $APK_OUT"; exit 1; }
echo "built: $APK_OUT ($(stat -c%s "$APK_OUT") bytes, sha256 $(sha256sum "$APK_OUT" | cut -d' ' -f1))"
