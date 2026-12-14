#!/bin/sh
bash "$(dirname "$0")/../../../tools/ci/require-binaries.sh" --no-install unzip \
  || { echo "FAIL: this gate cannot measure anything without unzip"; exit 3; }
# Verifies one IDENT Android APK against the set it is supposed to be.
#   ident-verify.sh <apk> <versionCode> <versionName> <store|full> [site-url]
#
# With a site URL, the payload build line inside the APK must be the build that site serves right now.
#
# store: the submission for AppGallery. Exactly INTERNET + ACCESS_NETWORK_STATE, no services, exactly one
#        receiver (the relaunch one, not exported), and no "Sentrix" anywhere the user can read.
# full:  the channel build phones installed from GitHub keep updating from. It carries
#        REQUEST_INSTALL_PACKAGES so its own updater can finish an install.
# Every check prints PASS or FAIL and a FAIL exits non-zero, so a bad APK never reaches a release.
set -e
APK=$1; VC=$2; VN=$3; KIND=$4; SITE=${5:-}
[ -f "$APK" ] || { echo "FAIL: no APK at $APK"; exit 1; }
BT=$(ls -d "${ANDROID_HOME:-$HOME/sdk}"/build-tools/* 2>/dev/null | sort -V | tail -1)
[ -x "$BT/aapt2" ] || { echo "FAIL: no aapt2 in ${BT:-the SDK}"; exit 1; }
case "$KIND" in
  store) WANT_PERMS="android.permission.ACCESS_NETWORK_STATE android.permission.INTERNET " ;;
  full)  WANT_PERMS="android.permission.ACCESS_NETWORK_STATE android.permission.INTERNET android.permission.REQUEST_INSTALL_PACKAGES " ;;
  *) echo "FAIL: kind must be store or full, got '$KIND'"; exit 1 ;;
esac
W=$(mktemp -d)
# One dump, guarded, and every check below reads this file instead of running aapt2 again. The old
# `|| true` here meant a broken aapt2 or an unreadable APK surfaced as "package is not app.sentrix",
# a verdict about the product produced by an instrument that had measured nothing.
if ! "$BT/aapt2" dump badging "$APK" > "$W/badging.txt" 2>&1; then
  echo "COULD-NOT-RUN: aapt2 could not read $APK, so nothing was measured"; sed -n '1,5p' "$W/badging.txt"; exit 3
fi
[ -s "$W/badging.txt" ] || { echo "COULD-NOT-RUN: aapt2 produced no output for $APK, so nothing was measured"; exit 3; }
grep -q "^package:" "$W/badging.txt" || { echo "COULD-NOT-RUN: aapt2's output carries no package line, so nothing was measured"; sed -n '1,5p' "$W/badging.txt"; exit 3; }
if ! "$BT/aapt2" dump xmltree --file AndroidManifest.xml "$APK" > "$W/manifest.txt" 2>&1 || [ ! -s "$W/manifest.txt" ]; then
  echo "COULD-NOT-RUN: aapt2 could not dump the manifest of $APK, so the manifest was not measured"; exit 3
fi
head -20 "$W/badging.txt"
grep -q "package: name='app.sentrix'" "$W/badging.txt" || { echo "FAIL: package is not app.sentrix"; exit 1; }
grep -q "versionCode='$VC'" "$W/badging.txt" || { echo "FAIL: versionCode is not $VC"; exit 1; }
grep -q "versionName='$VN'" "$W/badging.txt" || { echo "FAIL: versionName is not $VN"; exit 1; }
grep -q "application-label:'IDENT'" "$W/badging.txt" || { echo "FAIL: the launcher label is not IDENT"; exit 1; }
grep -qE "(min)?[sS]dkVersion:'23'" "$W/badging.txt" || { echo "FAIL: minSdk is not 23"; exit 1; }
grep -qE "targetSdkVersion:'34'" "$W/badging.txt" || { echo "FAIL: targetSdk is not 34"; exit 1; }
PERMS=$(grep -o "uses-permission: name='[^']*'" "$W/badging.txt" | sed "s/.*name='//;s/'//" | sort | tr '\n' ' ')
echo "permissions: $PERMS"
[ "$PERMS" = "$WANT_PERMS" ] || { echo "FAIL: the permission set for the $KIND build is not exactly: $WANT_PERMS"; exit 1; }
echo "PASS: label, package, version, sdk levels and permissions are the $KIND set"
grep -q "launchable-activity: name='app.sentrix.MainActivity'" "$W/badging.txt" || { echo "FAIL: the launch activity is not app.sentrix.MainActivity"; exit 1; }
echo "PASS: the launch activity is app.sentrix.MainActivity"
if [ "$KIND" = "store" ]; then
  # This used to refuse a store build any service or receiver at all. That was right until 2026-12-14, when
  # every product got a receiver for ACTION_MY_PACKAGE_REPLACED: Android closes an app when its package is
  # replaced and nothing reopened it, so an update moved the bytes and left the person on the home screen. A
  # store build without that receiver is the build that goes quiet after its own update, so the check now
  # asks the product's question instead of the old one: no services, and exactly one receiver - the relaunch
  # one, not exported, for that one action. Run 49382955293 is what caught the old wording: it failed this
  # step on a build that was correct, and the APK it refused was the first store build carrying the relaunch.
  STORE_RC=0
  python3 - "$W/manifest.txt" <<'PY3' || STORE_RC=$?
import re, sys
lines = open(sys.argv[1], encoding='utf-8', errors='replace').read().splitlines()

def blocks(kind):
    out, i = [], 0
    while i < len(lines):
        m = re.match(r'^(\s*)E: ' + kind + r'\b', lines[i])
        if not m:
            i += 1
            continue
        ind = len(m.group(1))
        body = [lines[i]]
        i += 1
        while i < len(lines):
            nxt = lines[i]
            if nxt.strip() and len(nxt) - len(nxt.lstrip()) <= ind:
                break
            body.append(nxt)
            i += 1
        out.append(body)
    return out

if blocks('service'):
    print('FAIL: the store build declares a service'); sys.exit(1)
recv = blocks('receiver')
if len(recv) != 1:
    print('FAIL: the store build declares %d receivers, and it must declare exactly one: the relaunch one' % len(recv))
    sys.exit(1)
text = '\n'.join(recv[0])
name = re.search(r':name\(0x[0-9a-f]+\)="([^"]+)"', text)
if not name or not name.group(1).endswith('.AfterUpdateReceiver'):
    print('FAIL: the store build\'s receiver is %s, not the relaunch receiver' % (name.group(1) if name else 'unnamed'))
    sys.exit(1)
exp = re.search(r':exported\(0x[0-9a-f]+\)=\(type 0x12\)(0x[0-9a-f]+)', text)
if exp and exp.group(1) != '0x0':
    print('FAIL: the relaunch receiver is exported (%s); it answers one system broadcast and nothing else may reach it' % exp.group(1))
    sys.exit(1)
acts = re.findall(r':name\(0x[0-9a-f]+\)="(android\.intent\.action\.[^"]+)"', text)
if acts != ['android.intent.action.MY_PACKAGE_REPLACED']:
    print('FAIL: the relaunch receiver answers %s, not exactly MY_PACKAGE_REPLACED' % (', '.join(acts) or 'no action'))
    sys.exit(1)
print('PASS: no services, and one receiver - %s, not exported, for MY_PACKAGE_REPLACED alone' % name.group(1))
PY3
  [ "$STORE_RC" -eq 0 ] || exit 1
fi
"$BT/apksigner" verify --print-certs "$APK" > "$W/certs.txt" 2>&1 || { echo "FAIL: apksigner verify failed"; cat "$W/certs.txt"; exit 1; }
head -4 "$W/certs.txt"
grep -q "CN=Sentrix" "$W/certs.txt" || { echo "FAIL: the certificate subject is not CN=Sentrix"; exit 1; }
grep -q "O=Aethon Group" "$W/certs.txt" || { echo "FAIL: the certificate organisation is not O=Aethon Group"; exit 1; }
echo "PASS: signed by the key the phones already trust (CN=Sentrix, O=Aethon Group)"
unzip -l "$APK" > "$W/zip.txt" 2>&1 || { echo "COULD-NOT-RUN: unzip could not list $APK, so its contents were not measured"; exit 3; }
ROUNDS=$(grep -c 'mipmap-.*/ic_launcher_round.png' "$W/zip.txt" || true)
echo "ic_launcher_round densities in the APK: $ROUNDS"
[ "$ROUNDS" -ge 5 ] || { echo "FAIL: the APK carries $ROUNDS ic_launcher_round files, not five"; exit 1; }
grep -q 'roundIcon' "$W/manifest.txt" || { echo "FAIL: the manifest declares no roundIcon, so a launcher asking for one has to guess"; exit 1; }
echo "PASS: a round icon exists at every density and the manifest declares it"
# "Sentrix" is judged on what a person can read. Scripts, styles and comments are code: the live page
# tests the WebView's user agent against /SentrixApp/, which no one sees.
VIS_RC=0
python3 - "$APK" <<'PY2' || VIS_RC=$?
import re, sys, zipfile
html = zipfile.ZipFile(sys.argv[1]).read('assets/index.html').decode('utf-8', 'replace')
vis = re.sub(r'<script\b.*?</script>', '', html, flags=re.S | re.I)
vis = re.sub(r'<style\b.*?</style>', '', vis, flags=re.S | re.I)
vis = re.sub(r'<!--.*?-->', '', vis, flags=re.S)
vis = re.sub(r'<[^>]+>', ' ', vis)
n = vis.count('Sentrix')
i = vis.count('IDENT')
print('visible "Sentrix" occurrences in the page:', n, '- visible "IDENT" occurrences:', i)
sys.exit(1 if n or not i else 0)
PY2
[ "$VIS_RC" -eq 0 ] || { echo "FAIL: the page either shows Sentrix where a person can read it, or never says IDENT at all"; exit 1; }
echo "PASS: nothing a person can read in the page says Sentrix, and the page reads IDENT"
# i18n.js is a strings file: every line of it is read by someone, so it is judged raw. index.html is
# judged on its rendered text above, and only there: its scripts carry identifiers such as
# /SentrixApp/, which no person reads. A raw grep over index.html contradicts that check and failed a
# correct build on 2026-12-08 (run 48036856362: "visible occurrences: 0" then FAIL on the same file).
n=$(unzip -p "$APK" assets/i18n.js 2>/dev/null | grep -o "Sentrix" | wc -l)
[ "$n" -eq 0 ] || { echo "FAIL: assets/i18n.js still shows Sentrix $n time(s), and every user-visible string lives in it"; exit 1; }
echo "PASS: the strings file that carries every user-visible string reads IDENT, and the page reads IDENT as rendered"
awk '{print $4}' "$W/zip.txt" | grep -E '^assets/.*\.(js|html|json)$' > "$W/assets.txt" || true
echo "Sentrix elsewhere in the bundle (identifiers and comments, not shown to anyone):"
while read -r a; do
  n=$(unzip -p "$APK" "$a" 2>/dev/null | grep -o "Sentrix" | wc -l)
  if [ "$n" -gt 0 ]; then
    echo "  $a: $n"
    unzip -p "$APK" "$a" | grep -o ".\{0,24\}Sentrix.\{0,16\}" | head -6 | sed 's/^/     /'
  fi
done < "$W/assets.txt"
unzip -p "$APK" assets/index.html > "$W/idx.html"
# The title is judged on what it says, not on matching one exact string: the console's page is titled
# "IDENT console", and demanding "<title>IDENT</title>" failed a correct build on 2026-12-08
# (run 48039990749). There is no <h1> on that page at all, so the brand is judged by the rendered text
# above, which now requires IDENT to be present as well as Sentrix to be absent.
TITLE=$(grep -o "<title>[^<]*</title>" "$W/idx.html" | head -1)
# defaulted-input-ok: the case below refuses anything that does not read IDENT, so an unreadable title fails the gate
echo "  window title: ${TITLE:-none}"
case "$TITLE" in
  *IDENT*) : ;;
  # defaulted-input-ok: the case below refuses anything that does not read IDENT, so an unreadable title fails the gate
  *) echo "FAIL: the window title does not read IDENT (${TITLE:-no title})"; exit 1 ;;
esac
case "$TITLE" in
  *entrix*) echo "FAIL: the window title still says Sentrix"; exit 1 ;;
esac
echo "PASS: the window title reads IDENT: $TITLE"
# The APK must say which build it carries, and it must carry the build it says. For a wrapper that is
# the site's page; for an app it is its own page, and the check is self-consistency: the sha256 in
# build.txt against the sha256 of the index.html actually inside the APK. That is the check that would
# have caught a v290 page inside an app while the site served v293, and it is also the check that would
# have caught an APK whose build line described a page it no longer contained.
unzip -p "$APK" assets/build.txt > "$W/build.txt" 2>/dev/null || { echo "FAIL: the APK carries no assets/build.txt, so it has no build line and no parity check"; exit 1; }
cat "$W/build.txt"
APK_BUILD=$(sed -n 's/^build=//p' "$W/build.txt")
[ -n "$APK_BUILD" ] || { echo "FAIL: assets/build.txt carries no build= line"; exit 1; }
echo "PASS: the APK carries a build line: $APK_BUILD"
BUILD_SHA=$(sed -n 's/^sha256=//p' "$W/build.txt")
if [ -n "$BUILD_SHA" ]; then
  unzip -p "$APK" assets/index.html > "$W/apk-index.html" 2>/dev/null || { echo "FAIL: the APK carries assets/build.txt but no assets/index.html"; exit 1; }
  PAGE_SHA=$(sha256sum "$W/apk-index.html" | cut -d' ' -f1)
  [ "$PAGE_SHA" = "$BUILD_SHA" ] || { echo "FAIL: assets/build.txt says the page is sha256 $BUILD_SHA and the page in the APK is $PAGE_SHA - the package describes a page it does not carry"; exit 1; }
  echo "PASS: the page inside the APK is the one its build line names ($PAGE_SHA)"
fi
if [ -n "$SITE" ]; then
  curl -fsS --max-time 90 "$SITE/" -o "$W/site.html" || { echo "FAIL: the site did not answer: $SITE"; exit 1; }
  SITE_BUILD=$(tr -d '\n' < "$W/site.html" | grep -oE '<meta name="build" content="[^"]*"' | head -1 | sed 's/.*content="//;s/"$//')
  echo "site build now: ${SITE_BUILD:-none}"
  [ "$APK_BUILD" = "$SITE_BUILD" ] || { echo "FAIL: the APK carries build '$APK_BUILD' and the site serves '$SITE_BUILD'"; exit 1; }
  echo "PASS: the payload in the APK is the build the site serves ($SITE_BUILD)"
fi
echo "PASS: $APK is the $KIND build, versionCode $VC, versionName $VN"
