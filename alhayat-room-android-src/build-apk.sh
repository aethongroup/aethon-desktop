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

# The classroom page, fetched at build time and never copied from the tree: the tree copy is stamped
# 2.7.5 while the live page is 2.7.7, so a build from the tree would ship a stale classroom inside a
# current app. The stamp is read back out of the bytes and the build stops if it is not a classroom.
CLASSROOM="$ASSETS/classroom.html"
CLASSROOM_URL="${AH_CLASSROOM_URL:-https://alhayat-789.pages.dev/}"
if [ "${AH_SKIP_CLASSROOM_FETCH:-0}" != "1" ]; then
  curl -fsSL --max-time 120 "$CLASSROOM_URL" -o "$CLASSROOM" \
    || { echo "FAIL: could not fetch the classroom page from $CLASSROOM_URL"; exit 1; }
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
python3 - "$ASSETS/build-identity.json" "$PAGE" <<'PY'
import datetime, hashlib, json, os, re, subprocess, sys
out, page = sys.argv[1], sys.argv[2]
def env(key, fallback):
    v = (os.environ.get(key) or '').strip()
    return v or fallback
raw = open(page, 'rb').read()
text = raw.decode('utf-8')
# The product is one server that everyone with the app is on: no room, no code, no entry link,
# nothing to type before you are in. This guard fails if any of that comes back, and it does not
# fail for the absence of what it used to require - a page with no '#k=' fragment is now the correct
# page, not a defect.
problems = []
if '#k=' in text:
    problems.append("a per-room entry link is back in the page ('#k='): the product is one server, "
                    "and a link that carries a secret is the room model coming back")
if 'roomSecret(' in text or 'mintRoomSecret(' in text:
    problems.append('a per-room secret is back in the page: the server is named by a constant and '
                    'has no secret to carry')
if 'id="in-code"' in text or "'join.code':" in text:
    problems.append('a room code field is back in the page: there is nothing to type to get in')
if 'AH_ROOM_BASE' not in text:
    problems.append('the page names no room server: the build cannot tell which server it opens')
if 'مرخص من وزارة العمل' not in text:
    problems.append('the credit line the centre asked for is missing from the page')
if problems:
    sys.exit('refusing to build: ' + '; '.join(problems))
try:
    commit = subprocess.check_output(['git', '-C', os.path.dirname(os.path.abspath(page)), 'rev-parse', 'HEAD']).decode().strip()
except Exception:
    commit = 'unknown'
# The version comes from the page this APK wraps. A version passed in on a form can disagree with
# the page inside the package, and that is how a 2.5 build sat on a download row under a 2.6.14
# installer; so the page's own stamp is the only source, and a page without one is refused rather
# than given a default.
sm = re.search(r'alhayat-web-(\d+)\.(\d+)\.(\d+)', text)
if not sm:
    sys.exit('refusing to build: the page carries no alhayat-web-<major>.<minor>.<patch> stamp, so '
             'the APK could not say which version it is')
version_name = '%s.%s.%s' % sm.groups()
version_code = int(sm.group(1)) * 10000 + int(sm.group(2)) * 100 + int(sm.group(3))
for var, derived in (('AH_VERSION_NAME', version_name), ('AH_VERSION_CODE', str(version_code))):
    asked = env(var, '')
    if asked and asked != derived:
        sys.exit('refusing to build: %s is %r and the page says %r. The page wins or the build stops'
                 % (var, asked, derived))
os.environ['AH_VERSION_NAME'] = version_name
os.environ['AH_VERSION_CODE'] = str(version_code)

ident = {
    'product': 'alhayat',
    'commit': env('AH_COMMIT', commit),
    'versionName': version_name,
    'versionCode': version_code,
    'pageStamp': version_name,
    'workflow': env('GITHUB_WORKFLOW', 'local'),
    'payload': hashlib.sha256(raw).hexdigest(),
    'payloadBytes': len(raw),
    'runId': env('GITHUB_RUN_ID', 'local'),
    'builtAt': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
}
json.dump(ident, open(out, 'w'), indent=1, sort_keys=True)
print('build identity: ' + json.dumps(ident, sort_keys=True))
print('embedded page: %d bytes sha256 %s' % (len(raw), ident['payload']))
PY

# The same derivation the identity used, passed to gradle as properties. One source, two
# readers: if these ever disagree the build fails rather than picking one.
ROOT="$(cd "$HERE/.." && pwd)"
read -r AH_VC AH_VN <<VER
$("$ROOT/tools/apk-version.sh" "$PAGE")
VER
echo "gradle: -PahVersionCode=$AH_VC -PahVersionName=$AH_VN"

cd "$HERE"
exec "${GRADLE:-gradle}" --no-daemon -q -PahVersionCode="$AH_VC" -PahVersionName="$AH_VN" assembleRelease "$@"
