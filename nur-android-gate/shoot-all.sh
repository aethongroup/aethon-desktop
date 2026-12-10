#!/usr/bin/env bash
# One emulator session, four apps. In capture mode each app is walked by its own walk file and handed to
# screens.sh, which keeps a picture only when the marker its name claims is on the glass. In discover
# mode nothing is claimed at all: the pass writes down what each app shows, English and Arabic, so the
# walks can be written from the glass rather than from the spec's hopes.
set -uo pipefail
MODE=${MODE:-discover}
APKDIR=${APKDIR:-apk}
OUTDIR=${OUTDIR:-screens}
export APKDIR
if [ "$MODE" = "discover" ]; then exec bash nur-android-gate/discover.sh; fi
mkdir -p "$OUTDIR"
FAILED=0
while IFS='|' read -r app pkg tag asset sha; do
  case "$app" in ''|\#*) continue ;; esac
  W="nur-android-gate/walks/$app.walk"
  echo "================ $app"
  if [ ! -s "$W" ] || ! grep -q '^shot ' "$W"; then
    echo "  no walk with shot lines for $app yet ($W), so nothing was captured for it"; FAILED=$((FAILED+1)); continue
  fi
  APK="$APKDIR/$asset" PKG="$pkg" APP="$app" WALK="$W" WANT_SHA256="$sha" OUT="$OUTDIR/$app" \
    bash nur-android-gate/screens.sh || FAILED=$((FAILED+1))
  # The app is left installed for the next app's turn only if it must be; uninstalling keeps the next
  # install from reusing a data directory that a previous app's walk filled.
  adb uninstall "$pkg" >/dev/null 2>&1 || true
done < nur-android-gate/store-manifest.txt
echo "=== session: $FAILED app(s) without a set"
[ "$FAILED" -eq 0 ] || echo "NOT MEASURED: at least one app has no set; see its block above. Exit 3."
[ "$FAILED" -eq 0 ] || exit 3
