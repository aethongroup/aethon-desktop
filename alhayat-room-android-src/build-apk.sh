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

# THE CLASSROOM PAGE COMES FROM THE TREE, NOT FROM A HOST. Until 2026-12-24 this fetched the page at
# build time from https://alhayat-789.pages.dev/ - an ad-hoc Pages project with no repository - so the
# surface a student reads lessons on inside a client's app had no source of record, could not be
# diffed, and could be replaced by whoever uploaded last. The snapshot in alhayat-classroom/index.html
# is that source of record now: it is the bytes the host was serving when it was taken (903,277 bytes,
# sha256 a5586fde74121d7d8ebf36efa41186af69a8ac006b888e5606a4ccd3f3dc96db, alhayat-web-2.7.14).
# A deliberate refresh is still possible - AH_CLASSROOM_URL names a host to fetch from - but it is a
# choice, and the fetched bytes then have to be committed before a build can ship them.
CLASSROOM="$ASSETS/classroom.html"
CLASSROOM_SRC="$(cd "$(dirname "$0")/.." && pwd)/alhayat-classroom/index.html"
CLASSROOM_URL="${AH_CLASSROOM_URL:-}"
if [ -n "$CLASSROOM_URL" ]; then
  curl -fsSL --max-time 120 "$CLASSROOM_URL" -o "$CLASSROOM" \
    || { echo "FAIL: could not fetch the classroom page from $CLASSROOM_URL"; exit 1; }
  echo "classroom page: fetched from $CLASSROOM_URL (a deliberate refresh; commit the bytes before shipping)"
else
  [ -f "$CLASSROOM_SRC" ] || { echo "FAIL: no classroom page at $CLASSROOM_SRC, and no AH_CLASSROOM_URL was named, so there is nothing to package"; exit 1; }
  cp "$CLASSROOM_SRC" "$CLASSROOM"
fi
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
echo "gradle: -PahVersionCode=$AH_VC -PahVersionName=$AH_VN"

cd "$HERE"
exec "${GRADLE:-gradle}" --no-daemon -q -PahVersionCode="$AH_VC" -PahVersionName="$AH_VN" assembleRelease "$@"
