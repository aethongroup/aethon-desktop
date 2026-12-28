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
# The product is one class per room, entered once by the link or code the teacher sends and remembered on
# the device after that: a returning launch goes straight into the document with nothing typed, and a page
# that can compute a room name out of itself is refused, because a room anyone can compute is a room anyone
# can read. So the page must carry no room link of its own (no '#k=' fragment, no room secret), and it must
# carry a way to make a code if it carries a field to enter one. Corrected 2026-12-28: this comment said
# "nothing to type before you are in", which stopped being true when the 27 Dec change closed the computed
# room - a guard whose comment describes a product that no longer exists sends the next reader to the wrong
# conclusion, and it did: the device gate went on failing a page that works.
def code_field_problems(page_text):
    """A code field is only wrong if nothing on the page makes a code.

    Measured 2026-12-28: the page gained a room code that is real - randomCode(6) mints one, #cl-make creates
    it, #cl-code and #cl-link show it with copy and share, and #in-code with #btn-code is how a student enters
    it, and the page's own Arabic tells the student to open the link the teacher sent or ask for the class
    code. The old rule refused any page carrying a code field, so its sentence ("there is nothing to type to
    get in") became false and it stopped a build of a page that works. The invariant it was reaching for is
    kept, and it is refused in both directions: a page that offers a code field must also create one, and a
    page that creates one must also accept one. Two strings a side rather than all eleven on the page, so a
    rename breaks one side of the check instead of all of it.
    """
    entry = 'id="in-code"' in page_text and 'id="btn-code"' in page_text
    makes = 'id="cl-make"' in page_text and 'id="cl-code"' in page_text
    out = []
    if entry and not makes:
        out.append('the page offers a code field and nothing on it creates a code: it asks the student for a '
                   'code and gives a teacher no way to make one (#in-code and #btn-code are here, #cl-make '
                   'and #cl-code are not)')
    if makes and not entry:
        out.append('the page creates a code and nothing on it accepts one: a teacher can make a code the app '
                   'has no field for (#cl-make and #cl-code are here, #in-code and #btn-code are not)')
    return out


# THE GUARD'S OWN FIXTURES, BOTH DIRECTIONS. A rule that refuses a working page is as bad as one that passes
# a broken one, and this rule has done both, so the passing page and the refusing page are planted here and run
# with AH_GUARD_SELFTEST=1. The refusing case is the one that matters: it is what the old rule was reaching for
# when it caught a half-built page this morning.
if os.environ.get('AH_GUARD_SELFTEST') == '1':
    both = 'id="in-code" id="btn-code" id="cl-make" id="cl-code"'
    entry_only = 'id="in-code" id="btn-code"'
    make_only = 'id="cl-make" id="cl-code"'
    neither = 'id="u-go" id="stagebar"'
    cases = [
        ('a page with the field and the generator passes', both, 0),
        ('a page with the field and nothing that makes a code is refused', entry_only, 1),
        ('a page that makes a code and has no field for it is refused', make_only, 1),
        ('a page with neither is not this guard\'s business', neither, 0),
    ]
    bad = 0
    for name, page, want in cases:
        got = len(code_field_problems(page))
        ok = got == want
        print(('PASS: ' if ok else 'FAIL: ') + name + ('' if ok else ' -> %d problem(s), wanted %d' % (got, want)))
        if not ok:
            bad += 1
    print('selftest: %d case(s), %d wrong' % (len(cases), bad))
    sys.exit(1 if bad else 0)

problems = []
if '#k=' in text:
    problems.append("a per-room entry link is back in the page ('#k='): the product is one server, "
                    "and a link that carries a secret is the room model coming back")
if 'roomSecret(' in text or 'mintRoomSecret(' in text:
    problems.append('a per-room secret is back in the page: the server is named by a constant and '
                    'has no secret to carry')
problems.extend(code_field_problems(text))
if 'SERVER_ID' not in text:
    problems.append('the page names no server: the build cannot tell which server it opens')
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
# A FIXTURE RUN IS NOT A BUILD. The python above exits 0 when every planted case behaves, and a zero exit would
# otherwise let this script fall through to gradle - the fixtures would print PASS and the build would carry on.
if [ "${AH_GUARD_SELFTEST:-0}" = "1" ]; then exit 0; fi

# The same derivation the identity used, passed to gradle as properties. One source, two
# readers: if these ever disagree the build fails rather than picking one.
ROOT="$(cd "$HERE/.." && pwd)"
read -r AH_VC AH_VN <<VER
$("$ROOT/tools/apk-version.sh" "$PAGE")
VER
echo "gradle: -PahVersionCode=$AH_VC -PahVersionName=$AH_VN"

cd "$HERE"
# ONE BOUNDED RETRY ON THE FETCH, AND ONLY ON A FETCH. Run 50642556595 died here on 2026-12-20 with
# "Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20" and nothing retried it, so the feed stayed a
# version behind with nobody to notice. The retry lives in tools/ci/fetch-retry.sh, which runs this once, and runs
# it once more ONLY when the failure names a fetch - printing the url and the attempt either way, and failing with
# that url when the second attempt fails too. A compile error or a refused guard is not retried.
bash "$HERE/../tools/ci/fetch-retry.sh" --name 'the alhayat APK build (assembleRelease)' -- \
  "${GRADLE:-gradle}" --no-daemon -q -PahVersionCode="$AH_VC" -PahVersionName="$AH_VN" assembleRelease "$@"
