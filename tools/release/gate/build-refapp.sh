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
ARGS=(--no-daemon -q :app:assembleDebug)
[ "$STALL" = 0 ] || ARGS+=("-PrefStall=$STALL")
./gradlew "${ARGS[@]}"
APK="$REF/app/build/outputs/apk/debug/app-debug.apk"
[ -f "$APK" ] || { echo "FAIL: gradle finished but there is no APK at $APK"; exit 1; }
PKG=$(python3 - <<'PY'
import zipfile,re
# The package id from the built manifest, so the caller never assumes it: the slow variant is a
# different id, and a gate that installed the wrong one would compare a build against itself.
z=zipfile.ZipFile('app/build/outputs/apk/debug/app-debug.apk')
m=z.read('AndroidManifest.xml')
m=m.decode('utf-16-le',errors='ignore')
ids=re.findall(r'com\.aethon\.refgate(?:\.slow)?', m)
print(sorted(set(ids))[0] if ids else '')
PY
)
[ -n "$PKG" ] || { echo "FAIL: the built manifest gave no package id"; exit 1; }
echo "$APK"
echo "$PKG"
