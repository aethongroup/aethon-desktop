#!/usr/bin/env bash
# One emulator session, four apps. In capture mode each app is walked by its own walk file and handed to
# screens.sh, which keeps a picture only when the marker its name claims is on the glass. In discover
# mode nothing is claimed at all: the pass writes down what each app shows, English and Arabic, so the
# walks can be written from the glass rather than from the spec's hopes.
#
# The Arabic set is a second walk per app (walks/<app>-ar.walk), run with the device in ar-EG. A product
# that renders no Arabic produces no Arabic set, and the run says so instead of shooting English again
# under an Arabic file name.
set -uo pipefail
# MODE is named by the caller and never defaulted: 'discover' and 'capture' write different things and
# a comparison that ran on a defaulted mode is a comparison nobody chose (hygiene defaulted-inputs,
# 2026-12-10; gate-common/gate-rules.md 4). No mode is a could-not-measure, not a pass.
MODE=${MODE:-}
if [ -z "$MODE" ]; then
  echo "COULD-NOT-RUN: no MODE was given, so this run does not know whether it is discovering screens or capturing them. Pass MODE=discover or MODE=capture and run it again."
  exit 3
fi
case "$MODE" in discover|capture) : ;; *) echo "COULD-NOT-RUN: MODE=$MODE is not a mode this script has (discover, capture), so nothing was done."; exit 3 ;; esac
APKDIR=${APKDIR:-apk}
OUTDIR=${OUTDIR:-screens}
# The table this pass works from. It is a file at a fixed path, so the default is not a guess; a caller
# overrides it to shoot one app instead of four (the EON store capture does), and every loop below reads
# the same file so the count and the loop can never describe different tables.
# defaulted-input-ok: fixed repository path, overridden only by an explicit caller.
MANIFEST=${MANIFEST:-nur-android-gate/store-manifest.txt}
export APKDIR MANIFEST
if [ "$MODE" = "discover" ]; then exec bash nur-android-gate/discover.sh; fi

# The account a walk creates is made inside the app, in the run, and its password is generated here so that
# it never sits in the repository and is never printed. The address carries the run id, so two runs cannot
# collide on one account. Each value is named by the caller or derived here, and an absence is tested rather
# than papered over with a fallback (hygiene defaulted-inputs, 2026-12-10): an address this script invented
# would be an account nobody asked for, and the seed would be writing into it.
# The display name is named by the caller (appgallery-shoot.yml), not written here: a name this script
# invented would be a value that reads like one the caller chose, and the account it creates would carry it.
SCREENS_NAME=${SCREENS_NAME:-}
SCREENS_EMAIL=${SCREENS_EMAIL:-}
if [ -z "$SCREENS_EMAIL" ] && [ -n "${GITHUB_RUN_ID:-}" ]; then
  SCREENS_EMAIL="screens+${GITHUB_RUN_ID}@aethongroup.dev"
fi
SCREENS_PW=${SCREENS_PW:-}
if [ -z "$SCREENS_PW" ]; then SCREENS_PW="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)"; fi
# The host the ident APK talks to, named by the caller like MODE. Nothing here can infer it, and the seed
# refuses without it, so the run says so instead of seeding a host of its own choosing.
SEED_BASE=${SEED_BASE:-}
export SCREENS_NAME SCREENS_EMAIL SCREENS_PW SEED_BASE
if [ -n "$SCREENS_EMAIL" ]; then
  echo "  the account this run makes in the app: $SCREENS_EMAIL (password generated here, not printed)"
fi
mkdir -p "$OUTDIR"

set_locale(){ # the framework is restarted, so every app is reopened cold afterwards
  adb root >/dev/null 2>&1 || true
  sleep 2
  adb shell "setprop persist.sys.locale $1" >/dev/null 2>&1 || true
  adb shell stop >/dev/null 2>&1 || true
  sleep 2
  adb shell start >/dev/null 2>&1 || true
  sleep 20
  for i in $(seq 1 60); do
    [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
    sleep 2
  done
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
  echo "  locale now: $(adb shell getprop persist.sys.locale | tr -d '\r')"
}

walk(){ # walk <app> <pkg> <asset> <sha> <walk file>
  local app=$1 pkg=$2 asset=$3 sha=$4 W=$5
  if [ ! -s "$W" ] || ! grep -q '^shot ' "$W"; then
    echo "  no walk with shot lines at $W, so nothing was captured for $app"; return 1
  fi
  APK="$APKDIR/$asset" PKG="$pkg" APP="$app" WALK="$W" WANT_SHA256="$sha" OUT="$OUTDIR/$app" \
    bash nur-android-gate/screens.sh
}

# fd 3, not stdin: a command in the loop body can read the manifest off stdin and end the loop after the
# first app, which is what happened to the discovery pass on 10 Dec.
FAILED=0
WANT=$(grep -vc '^#' "$MANIFEST")
SEEN=0
echo "=== English pass: the manifest names $WANT app(s)"
while IFS='|' read -r app pkg tag asset sha <&3; do
  case "$app" in ''|\#*) continue ;; esac
  echo "================ $app"
  SEEN=$((SEEN+1))
  walk "$app" "$pkg" "$asset" "$sha" "nur-android-gate/walks/$app.walk" || FAILED=$((FAILED+1))
  # IDENT's listing screens are the signed-in console, and an account created seconds ago is empty: the
  # capture that ran on 10 Dec failed its own assertion for exactly that reason (4 of 4 apps reached, one
  # pass with no set). The account is still made by the app's own Create account flow; it is then given
  # content through the console's own API, which is the same path its client takes.
  if [ "$app" = "ident" ]; then
    if [ -z "$SEED_BASE" ] || [ -z "$SCREENS_EMAIL" ] || [ -z "$SCREENS_NAME" ]; then
      echo "COULD-NOT-RUN: the ident seed needs SEED_BASE (the host its APK talks to), SCREENS_NAME, and SCREENS_EMAIL or GITHUB_RUN_ID to name the account it creates, and this run is missing one of them. The signed-in screens were not shot."
      FAILED=$((FAILED+1))
    else
      echo "=== the account this run made gets real content, through the console's own API"
      if BASE="$SEED_BASE" EMAIL="$SCREENS_EMAIL" PW="$SCREENS_PW" NAME="$SCREENS_NAME" bash nur-android-gate/ident-seed.sh; then
        walk "$app" "$pkg" "$asset" "$sha" "nur-android-gate/walks/ident-content.walk" || FAILED=$((FAILED+1))
      else
        echo "  the seed failed, so the signed-in screens have nothing real to show and are not shot"
        FAILED=$((FAILED+1))
      fi
    fi
  fi
  adb uninstall "$pkg" >/dev/null 2>&1 || true
done 3< "$MANIFEST"

if grep -qE '^shot ' nur-android-gate/walks/*-ar.walk 2>/dev/null; then
  echo "=== Arabic pass: the device is put in ar-EG and every app with an Arabic walk is shot again"
  set_locale ar-EG
  while IFS='|' read -r app pkg tag asset sha <&3; do
    case "$app" in ''|\#*) continue ;; esac
    echo "================ $app (ar)"
    walk "$app" "$pkg" "$asset" "$sha" "nur-android-gate/walks/$app-ar.walk" || FAILED=$((FAILED+1))
    adb uninstall "$pkg" >/dev/null 2>&1 || true
  done 3< "$MANIFEST"
  set_locale en-US
else
  echo "=== Arabic pass: NOT MEASURED - no walk file carries shot lines yet (walks/<app>-ar.walk)"
fi

echo "=== session: $SEEN of $WANT app(s) reached, $FAILED pass(es) without a set"
# Two separate failures, and the count is the one that hid on 10 Dec: an app the loop never reached looks
# exactly like an app that passed, because nothing compared the manifest with what was processed.
if [ "$SEEN" -ne "$WANT" ]; then
  echo "FAIL: the manifest names $WANT app(s) and this pass reached $SEEN of them - the loop stopped early."
  echo "NOT MEASURED: the apps it never reached have no set. Exit 3."
  exit 3
fi
[ "$FAILED" -eq 0 ] || { echo "NOT MEASURED: at least one app has no set; see its block above. Exit 3."; exit 3; }
echo "PASS: every app the manifest names was reached ($SEEN of $WANT)"
