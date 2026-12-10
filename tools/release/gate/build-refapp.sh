#!/usr/bin/env bash
# Build the reference APK for launch-ratio.sh. It is a separate tiny app, not a module of any product,
# so it never touches a product's build, signing key or release path.
#
#   bash tools/release/gate/build-refapp.sh                 -> com.aethon.refgate
#   REF_STALL_MS=4000 bash tools/release/gate/build-refapp.sh -> com.aethon.refgate.slow, 4 s slower
#
# Prints the APK path and the package id on the last two lines, which is what the caller needs.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REF="$HERE/refapp"
STALL=${REF_STALL_MS:-0}
cd "$REF"
chmod +x ./gradlew
# Gradle's own resolution retry is raised, so one 429 inside the build is retried before it surfaces.
ARGS=(--no-daemon -Dorg.gradle.internal.repository.max.tentatives=5 -Dorg.gradle.internal.repository.initial.backoff=2000 :app:assembleDebug)  # no -q: -q swallows the "refapp build: refStall=" line
[ "$STALL" = 0 ] || ARGS+=("-PrefStall=$STALL")
# A dependency the network did not deliver is not a build that does not compile. On 10 Dec a Maven 429
# made a wrapper compile row say "does not compile" when the compiler was never reached, and this is the
# same mechanism: the reference app would have gone red for the network and the launch ratio would have
# had nothing to measure. Three endings: a compiler failure is red, a resolution failure is
# COULD-NOT-RUN (3) with the artifact and the status, and the log is teed so the caller still reads the
# "refapp build: refStall=" line off this output.
GLOG="$REF/build/gradlew.log"
mkdir -p "$REF/build"
set +e
./gradlew "${ARGS[@]}" 2>&1 | tee "$GLOG"
grc=$?
set -e
if [ "$grc" != 0 ]; then
  if grep -qE 'Could not (resolve|GET|HEAD|download)|status code (429|5[0-9][0-9])|Read timed out|Connection reset' "$GLOG"; then
    echo "COULD-NOT-RUN: the reference app never reached the compiler - a dependency could not be fetched."
    grep -oE '(Could not resolve [^ ]+|Could not GET [^ ]+|Could not download [^ ]+)' "$GLOG" | sort -u | head -6 | sed 's/^/  /'
    grep -oE 'status code [0-9]+' "$GLOG" | sort -u | sed 's/^/  /'
    echo "  That is the network, not a reference app that does not build."
    exit 3
  fi
  echo "FAIL: the reference app does not compile"
  tail -25 "$GLOG" | sed 's/^/  /'
  exit 1
fi
APK="$REF/app/build/outputs/apk/debug/app-debug.apk"
[ -f "$APK" ] || { echo "FAIL: gradle finished but there is no APK at $APK"; exit 1; }
# The package id from the built manifest, so the caller never assumes it: the slow variant is a
# different id, and a gate that installed the wrong one would compare a build against itself.
# aapt2 reads the package attribute. The first version of this used a regex over the binary manifest
# and took sorted(set(matches))[0], which is the SHORTEST match: for the slow build, whose strings
# contain both com.aethon.refgate and com.aethon.refgate.slow, it reported the reference's id. Run
# 48276530826 then installed the slow build under .slow and launched .refgate, so both sides of the
# ratio were the reference and the known-bad proof compared an app with itself.
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
AAPT2=$(ls -1 "$SDK"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1 || true)
PKG=''
if [ -n "$AAPT2" ] && [ -x "$AAPT2" ]; then
  PKG=$("$AAPT2" dump badging "$APK" 2>/dev/null | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -1)
fi
if [ -z "$PKG" ]; then
  # No aapt2: take the LONGEST id found, never the shortest, and say which rule was used.
  echo "NOTE: no aapt2 under $SDK/build-tools, so the package id comes from the longest id in the manifest" >&2
  PKG=$(python3 - "$APK" <<'PY2'
import re,sys,zipfile
m=zipfile.ZipFile(sys.argv[1]).read('AndroidManifest.xml').decode('utf-16-le',errors='ignore')
ids=re.findall(r'com\.aethon\.refgate(?:\.slow)?', m)
print(max(set(ids), key=len) if ids else '')
PY2
  )
fi
[ -n "$PKG" ] || { echo "FAIL: the built manifest gave no package id"; exit 1; }
# The suffix and the stall come from one value, so one without the other means gradle did not see the
# property it was given, and a "known-bad" build that is not bad would be measured as if it were.
if [ "$STALL" != 0 ]; then
  case "$PKG" in
    *.slow) : ;;
    *) echo "FAIL: a build was ordered with a ${STALL} ms stall and its package is $PKG, without the .slow suffix."
       echo "      The property did not reach gradle, so the stall is not in it either. Nothing to measure."
       exit 1;;
  esac
fi
echo "$APK"
echo "$PKG"
