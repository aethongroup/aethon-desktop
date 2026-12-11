#!/usr/bin/env bash
# Install the APK this lane built, open it, and prove it is the window on screen.
#
# Why all four steps: a file that installs proves the APK is a valid archive and nothing more. A product
# that installs and then dies on launch is a worse release than one that never installed, because the
# person finds out after the download. So the measurement is: the package name read from the APK itself
# (not from the workflow, which can disagree), the install result, the launch result, and the window the
# device is actually showing afterwards.
#
# usage: apk-install-proof.sh --apk FILE [--settle SECONDS]
#        apk-install-proof.sh --self-test
# Exit 0 measured and consistent, 1 the APK did not install or did not come up, 3 could not measure.
set -uo pipefail

APK=""; SETTLE=5
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK="$2"; shift 2 ;;
    --settle) SETTLE="$2"; shift 2 ;;
    --self-test) SELF_TEST=1; shift ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done

ADB=${ADB:-adb}
MANIFEST=${MANIFEST_TOOL:-"python3 $(dirname "${BASH_SOURCE[0]}")/apk-manifest.py"}

cannot() { echo "CANNOT MEASURE: $*"; exit 3; }
fail() { echo "FAIL: $*"; exit 1; }

proof() {
  local apk="$1"
  [ -f "$apk" ] || cannot "the APK $apk does not exist, so nothing was installed"
  command -v "${ADB%% *}" >/dev/null 2>&1 || cannot "no adb on this machine, so the APK was not installed anywhere"

  local pkg vname vcode
  local manifest_out
  manifest_out=$($MANIFEST "$apk" 2>/dev/null)
  pkg=$(echo "$manifest_out" | awk '$1=="package"{print $2}')
  vname=$(echo "$manifest_out" | awk '$1=="versionName"{print $2}')
  vcode=$(echo "$manifest_out" | awk '$1=="versionCode"{print $2}')
  [ -n "$pkg" ] || fail "could not read a package name out of $apk, so there is nothing to look for on the device"
  echo "apk: $apk"
  echo "package read from the APK's own manifest: $pkg  versionName $vname  versionCode $vcode"

  local out
  out=$($ADB install -r "$apk" 2>&1)
  echo "$out" | tail -3
  echo "$out" | grep -q "Success" || fail "adb install did not report Success for $apk: $(echo "$out" | tail -1)"

  local act
  act=$($ADB shell cmd package resolve-activity --brief "$pkg" 2>/dev/null | tail -1 | tr -d '\r')
  [ -n "$act" ] || fail "$pkg installed but the device resolves no launchable activity for it"
  echo "launchable activity: $act"

  local started
  started=$($ADB shell am start -W -n "$act" 2>&1 | tr -d '\r')
  echo "$started" | tail -4
  echo "$started" | grep -qiE "Error|Exception" && fail "$pkg installed but did not start: $(echo "$started" | grep -iE 'Error|Exception' | head -1)"
  echo "$started" | grep -q "Status: ok" || fail "$pkg start did not report Status: ok"

  sleep "$SETTLE"
  local focus
  focus=$($ADB shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | tr -d '\r' | head -2)
  echo "foreground: $focus"
  echo "$focus" | grep -q "$pkg" || fail "$pkg started but is not the window on screen - the app is not what the person sees"

  # A pass carries what it measured. Six months from now the question will be which build was proven
  # where, and "ok" answers none of it.
  echo "PASS: $pkg $vname (versionCode $vcode) installed, started as $act, and is the foreground window on this device"
  return 0
}

self_test() {
  local dir; dir=$(mktemp -d)
  cat > "$dir/manifest" <<'EOF'
#!/usr/bin/env bash
echo "  package            app.sentrix"
echo "  versionName        2.2.31"
echo "  versionCode        20231"
EOF
  chmod +x "$dir/manifest"
  local ok=0 total=0
  run() { # name expect_exit fake_adb_body
    local name="$1" want="$2" body="$3"
    cat > "$dir/adb" <<EOF
#!/usr/bin/env bash
$body
EOF
    chmod +x "$dir/adb"
    touch "$dir/app.apk"
    ADB="$dir/adb" MANIFEST_TOOL="$dir/manifest" bash "${BASH_SOURCE[0]}" --apk "$dir/app.apk" --settle 0 >"$dir/out" 2>&1
    local got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS $name (exit $got)"; else echo "FAIL $name: exit $got, wanted $want"; sed -n '1,6p' "$dir/out"; fi
  }
  run "installs, starts and is in front" 0 'case "$1" in
  install) echo "Performing Streamed Install"; echo "Success" ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok"; echo "Activity: app.sentrix/.MainActivity" ;;
           dumpsys) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;;
         esac ;;
esac'
  run "install refuses" 1 'case "$1" in install) echo "Failure [INSTALL_FAILED_INVALID_APK]"; exit 1 ;; esac'
  run "starts but never comes to the front" 1 'case "$1" in
  install) echo "Success" ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           dumpsys) echo "  mCurrentFocus=Window{2 u0 com.android.launcher3/.Launcher}" ;;
         esac ;;
esac'
  run "starts with an error" 1 'case "$1" in
  install) echo "Success" ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Error: Activity not started" ;;
           dumpsys) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;;
         esac ;;
esac'
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ -n "${SELF_TEST:-}" ]; then self_test; exit $?; fi
[ -n "$APK" ] || cannot "no --apk given, so nothing was installed"
proof "$APK"
