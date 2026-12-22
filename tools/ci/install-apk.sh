#!/usr/bin/env bash
# Install the APK this lane built, on a device that may already carry a different build of the same package.
#
# The emulator images are not empty. SENTRIX's src gate refused on 11 December with
#   INSTALL_FAILED_VERSION_DOWNGRADE: Update version code 18 is older than current 20
# because the image shipped app.sentrix at 20 and the gate was installing 18 over it: the refusal was right
# and the setup was wrong - the gate was about to install over a newer build than the one it was proving.
# Testing an artifact means the device starts without the app, so whatever is on it is removed first, by
# name, and the log says what was removed and at which versionCode. A removal that does not take stops the
# run: an install that silently lands on top of the image's build proves the image, not the artifact.
#
# The downgrade refusal itself is not softened. If adb still reports one after the removal, that is two
# builds of this lane disagreeing - not a device state to clear - and it fails with the number in the log.
#
# usage: install-apk.sh APK|--apk FILE [--package PKG] [--adb CMD]
#        install-apk.sh --self-test
# Exit 0 installed, 1 the APK was not installed (or the device could not be cleared), 3 could not measure.
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }

ADB=${ADB:-adb}
APK=""; PKG=""
while [ $# -gt 0 ]; do
  case "$1" in
    --self-test) SELF_TEST=1; shift ;;
    --apk) APK="$2"; shift 2 ;;
    --package) PKG="$2"; shift 2 ;;
    --adb) ADB="$2"; shift 2 ;;
    -*) echo "unknown argument: $1"; exit 3 ;;
    *) APK="$1"; shift ;;
  esac
done

cannot() { echo "CANNOT MEASURE: $*"; exit 3; }
fail() { echo "FAIL: $*"; exit 1; }

# The versionCode the device reports for a package, or nothing. Read out of dumpsys package, which is the
# only place the installed build names itself; pm path says only that something is installed.
installed_version() {
  "$ADB" shell dumpsys package "$1" 2>/dev/null | tr -d '\r' \
    | sed -n 's/^[[:space:]]*versionCode=\([0-9][0-9]*\).*/\1/p' | head -1 || true
}
installed_path() {
  "$ADB" shell pm path "$1" 2>/dev/null | tr -d '\r' | head -1 || true
}

install_apk() {
  local apk="$1" pkg="${2:-}" path ver out
  [ -f "$apk" ] || cannot "the APK $apk does not exist, so nothing was installed"
  command -v "${ADB%% *}" >/dev/null 2>&1 || cannot "no adb (${ADB%% *}) on this machine, so the APK was not installed anywhere"
  if [ -z "$pkg" ]; then
    pkg=$(python3 "$(dirname "${BASH_SOURCE[0]}")/../release/apk-manifest.py" "$apk" 2>/dev/null | awk '$1=="package"{print $2}')
    [ -n "$pkg" ] || fail "could not read a package name out of $apk, so there is nothing to clear on the device"
  fi
  echo "install-apk: $apk -> $pkg"

  path=$(installed_path "$pkg")
  if [ -n "$path" ]; then
    ver=$(installed_version "$pkg")
    echo "the device already carries $pkg${ver:+ at versionCode $ver} ($path) - removing it, so the build under test is the one that runs"
    "$ADB" uninstall "$pkg" 2>&1 | tail -1 || true
    path=$(installed_path "$pkg")
    [ -z "$path" ] || fail "the build already on the device could not be removed ($path), so an install would test that build and not this one"
  fi

  out=$("$ADB" install -r "$apk" 2>&1)
  local rc=$?
  echo "$out" | tail -3
  if echo "$out" | grep -q "INSTALL_FAILED_VERSION_DOWNGRADE"; then
    fail "adb refused $apk as a version downgrade: the device still carries a newer build of $pkg ($(echo "$out" | grep -o 'current [0-9]*' | head -1)). Two builds of this lane disagree - the artifact was not tested"
  fi
  [ "$rc" = "0" ] || fail "adb install exited $rc for $apk"
  echo "$out" | grep -q "Success" || fail "adb install did not report Success for $apk: $(echo "$out" | tail -1)"
  echo "installed $pkg${ver:+ (replacing versionCode $ver)} from $apk"
  return 0
}

self_test() {
  local dir; dir=$(mktemp -d); local ok=0 total=0
  cat > "$dir/manifest" <<'PY'
#!/usr/bin/env bash
echo "  package            app.sentrix"
PY
  chmod +x "$dir/manifest"
  run() { # name want body
    local name="$1" want="$2" body="$3"
    rm -f "$dir/init"
    printf '#!/usr/bin/env bash\n%s\n' "$body" > "$dir/adb"
    chmod +x "$dir/adb"; : > "$dir/app.apk"
    STATEDIR="$dir" ADB="$dir/adb" bash "${BASH_SOURCE[0]}" --apk "$dir/app.apk" --package app.sentrix >"$dir/out" 2>&1
    local got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS $name (exit $got)"; else echo "FAIL $name: exit $got, wanted $want"; sed -n '1,8p' "$dir/out"; fi
  }
  run "a clean device installs the artifact" 0 'case "$1" in
  shell) case "$2" in pm) : ;; esac ;;
  install) echo "Success" ;;
esac'
  run "a newer build on the image is removed, then the artifact installs" 0 'state="$STATEDIR/s"
[ -f "$STATEDIR/init" ] || { echo 20 > "$state"; : > "$STATEDIR/init"; }
case "$1" in
  install) if [ -s "$state" ]; then echo "Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Update version code 18 is older than current 20]"; exit 1; fi; echo "Success" ;;
  uninstall) rm -f "$state"; echo "Success" ;;
  shell) case "$2" in pm) [ -s "$state" ] && echo "package:/data/app/app.sentrix/base.apk" ;; dumpsys) [ -s "$state" ] && echo "    versionCode=20 minSdk=24" ;; esac ;;
esac'
  run "a build that will not come off stops the run" 1 'case "$1" in
  uninstall) echo "Failure [DELETE_FAILED_INTERNAL_ERROR]" ;;
  shell) case "$2" in pm) echo "package:/data/app/app.sentrix/base.apk" ;; dumpsys) echo "    versionCode=20" ;; esac ;;
esac'
  run "a downgrade after the removal still refuses" 1 'case "$1" in
  shell) case "$2" in pm) : ;; esac ;;
  install) echo "Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Update version code 18 is older than current 20]"; exit 1 ;;
esac'
  echo "install-apk self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ -n "${SELF_TEST:-}" ]; then self_test; exit $?; fi
[ -n "$APK" ] || cannot "no APK given, so nothing was installed"
install_apk "$APK" "$PKG"
