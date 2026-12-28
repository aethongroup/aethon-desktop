#!/bin/bash
# Build MAKTAB's Android APK with Gradle, from the source in this directory.
#
#   MKT_VERSION_NAME=1.0.0 MKT_VERSION_CODE=10000 MKT_KEYSTORE_PATH=/path/maktab.keystore \
#   MKT_KEYSTORE_PASSWORD=... ./build-apk.sh
#
# THIS IS MAKTAB'S OWN SCRIPT, not the Al-Hayat room's with different words. It was a copy of that product's
# script until 2026-12-28, and the copy is what carried the room's key into a module whose applicationId is
# com.datum.maktab, plus a classroom-page block and an alhayat-web stamp guard for a page MAKTAB does not
# have. Renaming its constants would have cleared the borrowed-key lint while the build still assembled
# somebody else's page, so it is written against what MAKTAB actually ships.
#
# WHAT MAKTAB'S PACKAGE CONTAINS: app/src/main/assets/app.html - the library page, composed from
# alhayat-room/maktab/web by that tree's build-worker.mjs - plus brand/, icons/, manifest.webmanifest and
# version-check.js. There is no classroom page and no alhayat-web stamp, and this script does not pretend
# there is.
#
# THE GUARDS BELOW ARE THE ONES THIS PAGE CAN ACTUALLY FAIL. A guard copied from another product that cannot
# fail here is worse than no guard: it reads as protection and proves nothing.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ASSETS="$HERE/app/src/main/assets"
PAGE="$ASSETS/app.html"

# 1. THE PAGE IS THERE AND IS THE PAGE. The stub at alhayat-room/maktab/web/index.html is 658 bytes and a
#    template; the composed library page is megabytes. A build that packs the stub would ship an empty shell
#    that looks like a successful build, so the size is checked rather than assumed.
[ -f "$PAGE" ] || { echo "FAIL: no page at $PAGE - the publish run composes it from alhayat-room/maktab/web before this script runs"; exit 1; }
BYTES=$(wc -c < "$PAGE")
[ "$BYTES" -gt 1000000 ] || { echo "FAIL: the page at $PAGE is $BYTES bytes - that is the 658-byte stub or something like it, not the composed library page"; exit 1; }

# 2. EVERY SCRIPT THE PAGE CAN ASK FOR AT RUNTIME IS IN THE PACKAGE. The room froze on 1.5.36 because the
#    page asked for a script at runtime that the package did not carry; the same shape can happen here, so
#    the page's own code is read for the scripts it names and a missing one stops the build before an APK
#    exists. The source directory is MAKTAB's, not the room's.
python3 "$HERE/tools/asset-scripts.py" --page "$PAGE" --src "$(cd "$HERE/../alhayat-room/maktab/web" 2>/dev/null && pwd || echo "$HERE/../alhayat-room/maktab/web")" --assets "$ASSETS" \
  || { echo "FAIL: the packaged page can ask for a script the package does not carry"; exit 1; }

# 3. THE IN-APP UPDATER'S OWN FILE IS PRESENT. version-check.js is what asks the router for a newer build;
#    a package without it never learns that one exists, and nothing else in the app would notice.
[ -f "$ASSETS/version-check.js" ] || { echo "FAIL: the package carries no version-check.js, so the installed app could never see a newer build"; exit 1; }

# 4. THE NUMBERS ARE PASSED, NEVER DEFAULTED. A version that this file invents is a version nobody can
#    reproduce; the publish run reads them from the tree and passes them with -P.
: "${MKT_VERSION_NAME:?MKT_VERSION_NAME is not set - the publish run reads it from maktab-android-src/VERSION.json}"
: "${MKT_VERSION_CODE:?MKT_VERSION_CODE is not set - the publish run derives it and passes it}"
case "$MKT_VERSION_NAME" in
  *[!0-9.]*|'') echo "FAIL: MKT_VERSION_NAME '$MKT_VERSION_NAME' is not a dotted number"; exit 1 ;;
esac
case "$MKT_VERSION_CODE" in
  *[!0-9]*|'') echo "FAIL: MKT_VERSION_CODE '$MKT_VERSION_CODE' is not a number"; exit 1 ;;
esac

# 5. THE SIGNING KEY IS MAKTAB'S OWN. Android installs an update over an app only when the signature matches,
#    so a package signed with another product's key is an update of THAT product on a phone carrying both.
#    Note the messages inside ${VAR:?} carry no apostrophes: a quote inside that word is parsed as a quote,
#    so "product's" opened a quoted region that ran past the closing brace and only balanced against another
#    apostrophe further down the file. The script passed bash -n and its guards said the wrong thing.
: "${MKT_KEYSTORE_PATH:?MKT_KEYSTORE_PATH is not set - MAKTAB signs with its own key and will not borrow another product key}"
[ -f "$MKT_KEYSTORE_PATH" ] || { echo "FAIL: MKT_KEYSTORE_PATH points at $MKT_KEYSTORE_PATH, which is not a file"; exit 1; }
: "${MKT_KEYSTORE_PASSWORD:?MKT_KEYSTORE_PASSWORD is not set}"
ALIAS="${MKT_KEY_ALIAS:-maktab}"
[ "$ALIAS" = "maktab" ] || { echo "FAIL: MKT_KEY_ALIAS is '$ALIAS' and MAKTAB's alias is 'maktab' - an alias that names another product is how a package becomes that product's update"; exit 1; }

echo "building MAKTAB $MKT_VERSION_NAME (versionCode $MKT_VERSION_CODE), alias $ALIAS, page $BYTES bytes"
cd "$HERE"
./gradlew --no-daemon assembleRelease \
  -PmktVersionName="$MKT_VERSION_NAME" \
  -PmktVersionCode="$MKT_VERSION_CODE"

APK="$HERE/app/build/outputs/apk/release/app-release.apk"
[ -f "$APK" ] || { echo "FAIL: gradle finished and there is no $APK"; exit 1; }
echo "apk: $APK ($(wc -c < "$APK") bytes)"
echo "sha256: $(sha256sum "$APK" | cut -d' ' -f1)"
