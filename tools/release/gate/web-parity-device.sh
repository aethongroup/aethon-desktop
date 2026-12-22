#!/bin/sh
# Puts the app and the site side by side on one emulator, so "the app is not like the web" is a pair
# of pictures and a text comparison rather than an argument.
#
#   PKG=app.sentrix ACT=app.sentrix.MainActivity APK=IDENT.apk SITE=https://... bash web-parity-device.sh
#
# Writes ev/app.png (the app), ev/site.png (the same site in the device browser when it has one),
# ev/app.txt and ev/site.txt (the visible text of each), and prints the build id the APK carries next
# to the build the site serves.
#
# Exit codes, per the repo's gate contract: 0 pass, 1 fail, 3 could not measure.
#
# Rewritten 2026-12-21 after the EON run 50773468678, which printed FAIL twice, compared the app
# against Chrome's first-run screen, uploaded no pictures, and finished green:
#
#   * the build id was read from assets/build.txt only. EON, LUCID, PRISM and CORTEX stamp
#     assets/public/version.json and carry no build.txt, so a package that agreed with its site at
#     d94bfc1b read as "none" and the gate called it a difference. Both paths are read now, and a
#     package that carries neither is COULD-NOT-RUN, not a difference: an absent file is not a
#     disagreement.
#   * the FAIL line did not fail. It printed and fell through to the last command in the script, so the
#     exit code came from `ls`, and gate-exit.sh - which translates the exit code and nothing else -
#     turned a red verdict into "passed". The verdict now sets the exit code and the script ends on an
#     explicit exit.
#   * the "site" frame was Chrome's first-run screen, so the string comparison measured the browser
#     against the product and passed. First-run is dismissed, the page is opened again, and if the
#     frame still is not the site's own page - by its title, or by the window in front - that is
#     COULD-NOT-RUN, never a pass.
#
# --selftest runs the reading and comparison against planted fixtures, including the two that must
# fail, without adb or an emulator.

set -u
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v unzip >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no unzip on this machine, so nothing was proved here"; exit 3; }

# The build id a package carries, wherever this fleet puts it. Prints it, or prints nothing and
# returns 1 when the package states none.
apk_build() {
  apk=$1
  v=$(unzip -p "$apk" assets/public/version.json 2>/dev/null | tr -d '\n' \
      | grep -o '"build"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 \
      | sed 's/.*"\([^"]*\)"$/\1/')
  if [ -n "$v" ] && [ "$v" != "null" ]; then printf '%s\n' "$v"; return 0; fi
  t=$(unzip -p "$apk" assets/build.txt 2>/dev/null | sed -n 's/^build=//p' | head -1)
  if [ -n "$t" ]; then printf '%s\n' "$t"; return 0; fi
  return 1
}

# The verdict on one pair of build ids. Prints the line and returns the exit code the gate must carry.
compare_builds() {
  apk_b=$1; site_b=$2
  if [ -z "$apk_b" ] && [ -z "$site_b" ]; then
    echo "COULD-NOT-RUN: neither the package nor the site states a build id, so there is nothing to compare"
    return 3
  fi
  if [ -z "$apk_b" ]; then
    echo "COULD-NOT-RUN: the APK states no build id in assets/public/version.json or assets/build.txt; the site serves ${site_b}"
    return 3
  fi
  if [ -z "$site_b" ]; then
    echo "COULD-NOT-RUN: the site serves no <meta name=\"build\">; the APK carries ${apk_b}"
    return 3
  fi
  if [ "$apk_b" = "$site_b" ]; then
    echo "PASS: the app carries the build the site serves (${apk_b})"
    return 0
  fi
  echo "FAIL: the app carries ${apk_b} and the site serves ${site_b}"
  return 1
}

# The first-run screens a fresh emulator's Chrome shows before any page. They are the browser talking,
# not the product, and one of them ("Use without an account") is a button to press.
FIRST_RUN='Welcome to Chrome|Use without an account|Accept & continue|No thanks|Turn on sync|Add account to device'

tap_text() {
  want=$1
  node=$(tr '>' '\n' < /tmp/site.xml | grep -F "text=\"$want\"" | head -1)
  [ -n "$node" ] || return 1
  bounds=$(printf '%s' "$node" | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
  [ -n "$bounds" ] || return 1
  set -- $bounds
  adb shell input tap $(( ($1 + $3) / 2 )) $(( ($2 + $4) / 2 )) >/dev/null 2>&1
}

dump_site() {
  adb shell uiautomator dump /sdcard/site.xml >/dev/null 2>&1 \
    && adb pull /sdcard/site.xml /tmp/site.xml >/dev/null 2>&1 || return 1
  grep -o 'text="[^"]*"' /tmp/site.xml | sed 's/text="//;s/"$//' | grep -v '^$' | sort -u > ev/site.txt
}

selftest() {
  d=$(mktemp -d); bad=0; n=0
  mkdir -p "$d/v" "$d/t" "$d/n"
  python3 - "$d" <<'PY'
import sys, zipfile, os
d = sys.argv[1]
with zipfile.ZipFile(os.path.join(d, "v.apk"), "w") as z:
    z.writestr("assets/public/version.json", '{"product":"eon","version":"1.12.33","build":"d94bfc1b"}')
with zipfile.ZipFile(os.path.join(d, "t.apk"), "w") as z:
    z.writestr("assets/build.txt", "build=abc123\n")
with zipfile.ZipFile(os.path.join(d, "n.apk"), "w") as z:
    z.writestr("assets/public/version.json", '{"product":"x","build":null}')
    z.writestr("AndroidManifest.xml", "not a manifest")
PY
  # Reading: the two places this fleet writes the id, and the package that states none.
  out=$(apk_build "$d/v.apk"); n=$((n+1)); [ "$out" = "d94bfc1b" ] || { echo "FAIL selftest: version.json build was read as '${out}'"; bad=$((bad+1)); }
  out=$(apk_build "$d/t.apk"); n=$((n+1)); [ "$out" = "abc123" ] || { echo "FAIL selftest: build.txt build was read as '${out}'"; bad=$((bad+1)); }
  out=$(apk_build "$d/n.apk"); rc=$?; n=$((n+1)); [ -z "$out" ] && [ "$rc" = 1 ] || { echo "FAIL selftest: a package with no build id was read as '${out}' rc=$rc"; bad=$((bad+1)); }
  # Comparing: agreement passes, a difference fails, and an absence is could-not-run rather than a fail.
  out=$(compare_builds d94bfc1b d94bfc1b); rc=$?; n=$((n+1)); [ "$rc" = 0 ] || { echo "FAIL selftest: agreeing builds did not pass: $out"; bad=$((bad+1)); }
  out=$(compare_builds d94bfc1b 0badf00d); rc=$?; n=$((n+1)); [ "$rc" = 1 ] || { echo "FAIL selftest: differing builds did not fail: $out"; bad=$((bad+1)); }
  out=$(compare_builds "" d94bfc1b); rc=$?; n=$((n+1)); [ "$rc" = 3 ] || { echo "FAIL selftest: an APK with no build id was not could-not-run: $out"; bad=$((bad+1)); }
  out=$(compare_builds d94bfc1b ""); rc=$?; n=$((n+1)); [ "$rc" = 3 ] || { echo "FAIL selftest: a site with no build id was not could-not-run: $out"; bad=$((bad+1)); }
  # The first-run test itself: Chrome's own words must be recognised as the browser, not the product.
  printf 'Welcome to Chrome\nUse without an account\n' > "$d/fr.txt"; n=$((n+1))
  grep -qE "$FIRST_RUN" "$d/fr.txt" || { echo "FAIL selftest: Chrome's first-run screen was not recognised"; bad=$((bad+1)); }
  printf 'EON\nاعرف اكتر\n' > "$d/ok.txt"; n=$((n+1))
  grep -qE "$FIRST_RUN" "$d/ok.txt" && { echo "FAIL selftest: a product page was mistaken for the browser's first run"; bad=$((bad+1)); }
  rm -rf "$d"
  if [ "$bad" = 0 ]; then echo "SELFTEST OK: ${n} cases, 0 failed (both build paths read, agreement passes, a difference fails, an absence is could-not-run, first-run recognised both ways)"; return 0; fi
  echo "SELFTEST FAILED: ${bad} of ${n}"; return 1
}

if [ "${1:-}" = "--selftest" ]; then selftest; exit $?; fi

bash "$(dirname "$0")/../../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
: "${APK:?no APK}"; : "${PKG:?no package}"; : "${ACT:?no activity}"; : "${SITE:?no site}"
mkdir -p ev
RC=0
worse() { case "$1" in 1) RC=1 ;; 3) [ "$RC" = 1 ] || RC=3 ;; esac; }

echo "--- the build id inside the APK"
APK_BUILD=$(apk_build "$APK") || APK_BUILD=""
echo "--- the build the site serves"
SITE_BUILD=""
SITE_TITLE=""
if curl -fsS --max-time 60 "$SITE/" -o /tmp/site.html; then
  SITE_BUILD=$(tr -d '\n' < /tmp/site.html | grep -oE '<meta name="build" content="[^"]*"' | head -1 | sed 's/.*content="//;s/"$//')
  SITE_TITLE=$(tr -d '\n' < /tmp/site.html | sed -n 's:.*<title[^>]*>\([^<]*\)</title>.*:\1:p' | head -1)
else
  echo "COULD-NOT-RUN: the site did not answer at ${SITE}/"
fi
echo "apk build:  ${APK_BUILD:-none}"
echo "site build: ${SITE_BUILD:-none}"
compare_builds "$APK_BUILD" "$SITE_BUILD" || worse $?
[ -z "$SITE_BUILD" ] && worse 3

echo "--- install and open"
# A build that cannot reach a frame must never pass a gate. PRISM shipped four releases that crashed before
# their first frame - WebViewAssetLoader rejects a handler path that does not end in "/" - and every gate
# stayed green because none of them asserted that the app opens. This one does, for every wrapper that uses it.
FF=0; bash "$(dirname "$0")/first-frame.sh" "$APK" "$PKG" "$PKG/$ACT" 60 || FF=$?
if [ "$FF" = 3 ]; then echo "COULD-NOT-RUN: the device parity reading was not measured (first-frame.sh says why above)"; exit 3; fi
[ "$FF" = 0 ] || { echo "FAIL: the app did not reach a drawn frame"; exit 1; }
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
sleep 12
adb exec-out screencap -p > ev/app.png
adb shell uiautomator dump /sdcard/app.xml >/dev/null 2>&1 && adb pull /sdcard/app.xml /tmp/app.xml >/dev/null 2>&1 && grep -o 'text="[^"]*"' /tmp/app.xml | sed 's/text="//;s/"$//' | grep -v '^$' | sort -u > ev/app.txt || true
echo "app visible strings: $(wc -l < ev/app.txt 2>/dev/null || echo 0)"
head -25 ev/app.txt 2>/dev/null || true

echo "--- the same site in the device's browser"
BROWSER=$(adb shell pm list packages 2>/dev/null | tr -d '\r' | sed 's/package://' | grep -E '^(com\.android\.chrome|com\.chrome\.android|org\.chromium\.chromium|com\.android\.browser)$' | head -1)
if [ -n "$BROWSER" ]; then
  echo "browser: $BROWSER"
  opened=0
  i=1
  while [ "$i" -le 3 ]; do
    adb shell am start -a android.intent.action.VIEW -d "$SITE/" "$BROWSER" >/dev/null 2>&1 \
      || adb shell am start -a android.intent.action.VIEW -d "$SITE/" >/dev/null 2>&1
    sleep 8
    dump_site || true
    if grep -qE "$FIRST_RUN" ev/site.txt 2>/dev/null; then
      echo "first-run screen in front, dismissing (attempt $i)"
      tap_text "Use without an account" || tap_text "No thanks" || tap_text "Accept & continue" || true
      sleep 5
      # and go back to the page the browser was asked for
      continue
    fi
    opened=1
    break
  done
  sleep 6
  adb exec-out screencap -p > ev/site.png
  dump_site || true
  echo "site visible strings: $(wc -l < ev/site.txt 2>/dev/null || echo 0)"
  head -25 ev/site.txt 2>/dev/null || true
  FOCUS=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 mCurrentFocus || true)
  echo "window in front: ${FOCUS:-unreadable}"
  if [ "$opened" = 0 ] || grep -qE "$FIRST_RUN" ev/site.txt 2>/dev/null; then
    echo "COULD-NOT-RUN: the device's browser never showed the site - it was still on Chrome's own first-run screen, so the string comparison would have measured the browser"
    worse 3
  elif ! printf '%s' "$FOCUS" | grep -q "$BROWSER"; then
    echo "COULD-NOT-RUN: the site frame was not the browser's window (${FOCUS:-unreadable})"
    worse 3
  else
    TITLE_WORD=$(printf '%s' "$SITE_TITLE" | tr ' ' '\n' | grep -E '^[A-Za-z0-9]{4,}$' | head -1)
    if [ -n "$TITLE_WORD" ] && ! grep -qiF -- "$TITLE_WORD" ev/site.txt; then
      echo "COULD-NOT-RUN: the browser is showing something that does not carry the site's own title (${SITE_TITLE:-none}), so this frame is not the product"
      worse 3
    fi
  fi
  echo "--- strings the app shows that the site does not"
  comm -23 ev/app.txt ev/site.txt 2>/dev/null | head -20 || true
  echo "--- strings the site shows that the app does not"
  comm -13 ev/app.txt ev/site.txt 2>/dev/null | head -20 || true
else
  echo "COULD-NOT-RUN: this emulator image has no browser, so the site frame could not be taken on the device"
  echo "no browser on the image" > ev/site.txt
  worse 3
fi

ls -l ev
echo "gate result: ${RC} (0 pass, 1 fail, 3 could not measure)"
exit "$RC"
