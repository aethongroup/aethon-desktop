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
import datetime, hashlib, json, os, subprocess, sys
out, page = sys.argv[1], sys.argv[2]
def env(key, fallback):
    v = (os.environ.get(key) or '').strip()
    return v or fallback
raw = open(page, 'rb').read()
text = raw.decode('utf-8')
problems = []
if '#k=' not in text:
    problems.append("the page has no per-room link fragment ('#k='): it is the pre-2.5 page that joins one fixed room")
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
ident = {
    'product': 'alhayat',
    'commit': env('AH_COMMIT', commit),
    'versionName': env('AH_VERSION_NAME', '2.5'),
    'versionCode': int(env('AH_VERSION_CODE', '16')),
    'payload': hashlib.sha256(raw).hexdigest(),
    'payloadBytes': len(raw),
    'runId': env('GITHUB_RUN_ID', 'local'),
    'builtAt': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
}
json.dump(ident, open(out, 'w'), indent=1, sort_keys=True)
print('build identity: ' + json.dumps(ident, sort_keys=True))
print('embedded page: %d bytes sha256 %s' % (len(raw), ident['payload']))
PY

cd "$HERE"
exec "${GRADLE:-gradle}" --no-daemon -q assembleRelease "$@"
