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
problems = []
# The page's own model is checked by tools/assert-page-model.sh, which names the one-server model:
# eleven strings that must be present and ten that must not. It replaced a check for a '#k=' fragment,
# which was how the OLD room model joined, so a correct 2.7.0 page with no fragment failed a build that
# should have passed. Nothing here asserts a fragment, a code, a link or a room: all four are gone by
# design, and a guard that names them either fails a good page or gets deleted the next time it is
# inconvenient.
import subprocess
# Walk up from the page until the guard is found, rather than counting directories: the tree moves,
# and a wrong count would silently skip the check by pointing at a path that does not exist.
guard = None
d = os.path.dirname(os.path.abspath(page))
while d and d != '/':
    cand = os.path.join(d, 'tools', 'assert-page-model.sh')
    if os.path.exists(cand):
        guard = cand
        break
    d = os.path.dirname(d)
if not guard:
    sys.exit('refusing to build: tools/assert-page-model.sh was not found above the page, so the page model was not checked')
rc = subprocess.call(['sh', guard, page])
if rc != 0:
    sys.exit('refusing to build: the page is not the model this product ships (assert-page-model exit %d)' % rc)
if "const ROOM_CODE = 'ALHYAT'" in text:
    problems.append('the fixed room constant is back in the page')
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
