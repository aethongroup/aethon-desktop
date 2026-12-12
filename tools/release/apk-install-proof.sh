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

  # The image can arrive with the app already on it, at a build this lane did not make: the signing proof's
  # emulator carried versionCode 20, so installing the artifact under test (18) was refused with
  # INSTALL_FAILED_VERSION_DOWNGRADE - the gate was installing over a newer build than the one it was proving.
  # Testing the artifact means the device starts without it, so whatever is there is removed first, by name.
  # The refusal itself stays: a downgrade reported after this is a conflict between two builds in the lane.
  local pre_path pre_ver
  pre_path=$($ADB shell pm path "$pkg" 2>/dev/null | tr -d '\r')
  if [ -n "$pre_path" ]; then
    pre_ver=$($ADB shell dumpsys package "$pkg" 2>/dev/null | tr -d '\r' | awk -F= '/^[[:space:]]*versionCode=/{split($2,a," "); print a[1]; exit}')
    echo "the device already carries $pkg${pre_ver:+ at versionCode $pre_ver} ($pre_path) - removing it, so the build under test is the one that runs"
    $ADB uninstall "$pkg" 2>&1 | tail -1
    pre_path=$($ADB shell pm path "$pkg" 2>/dev/null | tr -d '\r')
    [ -z "$pre_path" ] || fail "the build already on the device could not be removed ($pre_path), so an install would test that build and not this one"
  fi

  local out
  out=$($ADB install -r "$apk" 2>&1)
  echo "$out" | tail -3
  if echo "$out" | grep -q "INSTALL_FAILED_VERSION_DOWNGRADE"; then
    fail "adb refused $apk as a version downgrade: the device still carries a newer build of $pkg ($(echo "$out" | grep -o 'current [0-9]*' | head -1)). That is two builds of this lane disagreeing, not a device state to clear, and the artifact was not tested"
  fi
  echo "$out" | grep -q "Success" || fail "adb install did not report Success for $apk: $(echo "$out" | tail -1)"

  local act
  act=$($ADB shell cmd package resolve-activity --brief "$pkg" 2>/dev/null | tail -1 | tr -d '\r')
  [ -n "$act" ] || fail "$pkg installed but the device resolves no launchable activity for it"
  echo "launchable activity: $act"

  local started
  started=$($ADB shell am start -W -n "$act" 2>&1 | tr -d '\r')
  # The whole answer, not its last four lines: "Status: ok" is the line above Activity/TotalTime/WaitTime and a
  # tail drops it, which is exactly the line that says whether the start was accepted at all.
  echo "$started"
  echo "$started" | grep -qiE "Error|Exception" && fail "$pkg installed but did not start: $(echo "$started" | grep -iE 'Error|Exception' | head -1)"
  echo "$started" | grep -q "Status: ok" || fail "$pkg start did not report Status: ok"

  # Wait for the window to change, rather than sleeping a fixed time and reading whatever is there. A start that
  # was accepted shows the launcher for a moment while the activity resumes; reading at that moment is not a
  # measurement of the app, and it is not a product failure either. Bounded, so a real failure still fails.
  local focus waited=0
  while :; do
    focus=$($ADB shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | tr -d '\r' | head -2)
    echo "$focus" | grep -q "$pkg" && break
    [ "$waited" -ge "$((SETTLE * 3))" ] && break
    sleep 1; waited=$((waited + 1))
  done
  echo "foreground after ${waited}s (settle floor ${SETTLE}s): $focus"
  if ! echo "$focus" | grep -q "$pkg"; then
    # A launcher in focus after the wait has two very different causes, and on 48959088436 the log could not
    # tell them apart: the app dying on launch, or the window never being brought forward. Both leave the
    # launcher focused and both read the same. So the failure carries what separates them - whether the
    # process is alive, what the activity manager says is resumed, and the app's own lines in logcat.
    local pid alog
    pid=$($ADB shell pidof "$pkg" 2>/dev/null | tr -d '\r' | head -1)
    echo "  process: ${pid:-<none - the app is not running>}"
    echo "  resumed: $($ADB shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -E 'topResumedActivity|mResumedActivity' | head -2 | tr '\n' ' ')"
    alog=$($ADB logcat -d -v brief 2>/dev/null | grep -iE 'AndroidRuntime|FATAL EXCEPTION|$pkg|ActivityManager' | tail -40)
    echo "  logcat, the app and anything that crashed (last 40):"
    echo "$alog" | sed 's/^/    /'
    # Three readings look alike from outside and are three different defects: alive and drawing behind the
    # launcher (a window or intent defect), dead after a Java crash (a product defect named by AndroidRuntime),
    # and dead with nothing in the main log at all - which is the native kill, the low-memory kill, or a
    # global handler that swallowed the throw. The last one is only visible in the crash buffer and in the
    # exit record, so those are collected here rather than guessed at from silence.
    if [ -z "$pid" ] && ! echo "$alog" | grep -qiE 'FATAL EXCEPTION|AndroidRuntime'; then
      echo "  the process is gone and the main log carries no Java crash, so the crash buffer and the exit record:"
      $ADB logcat -b crash -d -v brief 2>/dev/null | tail -20 | sed 's/^/    crash| /'
      $ADB shell dumpsys activity exit-info "$pkg" 2>/dev/null | tr -d '\r' | tail -20 | sed 's/^/    exit| /'
    fi
    fail "$pkg started but is not the window on screen - the app is not what the person sees"
  fi

  # A pass carries what it measured. Six months from now the question will be which build was proven
  # where, and "ok" answers none of it.
  echo "PASS: $pkg $vname (versionCode $vcode) installed, started as $act, and is the foreground window on this device"
  # What this proves and what it does not, said in the pass itself rather than left for someone to assume.
  # The device starts without the package (anything carrying the name is removed above), so this is a first
  # install onto a clean device. It does not cover installing over an existing copy signed with a different
  # key, which is refused with INSTALL_FAILED_UPDATE_INCOMPATIBLE and is the shape a person meets when the
  # signing key changed under them - that failure never reaches a start, so no line here can stand for it.
  echo "  covers: a clean-device first install. It does not cover install-over of an existing copy under a different signing key."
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
    rm -f "$dir/init"
    cat > "$dir/adb" <<EOF
#!/usr/bin/env bash
$body
EOF
    chmod +x "$dir/adb"
    touch "$dir/app.apk"
    STATEDIR="$dir" ADB="$dir/adb" MANIFEST_TOOL="$dir/manifest" bash "${BASH_SOURCE[0]}" --apk "$dir/app.apk" --settle 0 >"$dir/out" 2>&1
    local got=$?
    total=$((total+1))
    # One line per verdict, labelled as a self-test result: a case that passes and a case that fails are
    # two different assertions, and the coverage record counts assertion lines - so they are not written
    # on the same line, where only the failing half was visible to it.
    if [ "$got" = "$want" ]; then
      ok=$((ok+1))
      echo "PASS self-test: $name (exit $got)"
    else
      echo "FAIL self-test: $name: exit $got, wanted $want"
      sed -n '1,6p' "$dir/out"
    fi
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
  # The signing proof's case: the image ships versionCode 20, the artifact under test is 18, and `install -r`
  # refuses the downgrade. The gate has to remove the preinstalled build by name and then prove the artifact,
  # and the log has to say it did - a silent uninstall is how a gate ends up testing the image's build.
  run "the image already carries a newer build, so it is removed and the artifact is proven" 0 'state="$STATEDIR/installed"
# the build on the image is present from the first call, and not recreated once removed
if [ ! -f "$STATEDIR/init" ]; then echo 20 > "$state"; : > "$STATEDIR/init"; fi
case "$1" in
  install) if [ -s "$state" ]; then echo "Performing Streamed Install"; echo "adb: failed to install app.apk: Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Update version code 18 is older than current 20]"; exit 1; fi
           echo "Performing Streamed Install"; echo "Success" ;;
  uninstall) rm -f "$state"; echo "Success" ;;
  shell) case "$2" in
           pm) [ -s "$state" ] && echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok"; echo "Activity: app.sentrix/.MainActivity" ;;
           dumpsys) case "$3" in
                      package) [ -s "$state" ] && echo "    versionCode=20 minSdk=24 targetSdk=34" ;;
                      *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;;
                    esac ;;
         esac ;;
esac'
  # The other half of that case: an uninstall that does not take must stop the run, not be papered over.
  run "the preinstalled build will not come off, so the artifact is not tested" 1 'state="$STATEDIR/installed"
if [ ! -f "$STATEDIR/init" ]; then echo 20 > "$state"; : > "$STATEDIR/init"; fi
case "$1" in
  uninstall) echo "Success" ;;
  shell) case "$2" in
           pm) echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           dumpsys) case "$3" in package) echo "    versionCode=20" ;; esac ;;
         esac ;;
esac'
  # The downgrade refusal, reached without the removal: a package can be absent from `pm path` and still be
  # carried for another user, and `install -r` then reports the downgrade. The gate has to name the conflict
  # between two builds of the lane, not call it a device state to clear.
  run "the removal found nothing and the install still reports a downgrade" 1 'case "$1" in
  install) echo "Performing Streamed Install"; echo "adb: failed to install app.apk: Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Update version code 18 is older than current 20]"; exit 1 ;;
  shell) case "$2" in pm) ;; esac ;;
esac'
  # A package that installs and resolves no launchable activity is not a build that opens. Nothing after
  # this point can measure anything, so the gate stops here and says which of the two it saw.
  run "installs but the device resolves no launchable activity" 1 'case "$1" in
  install) echo "Success" ;;
  shell) case "$2" in pm) ;; cmd) ;; esac ;;
esac'
  # A start that does not report Status: ok did not start, even when it prints no error.
  run "starts but does not report Status: ok" 1 'case "$1" in
  install) echo "Success" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: timeout" ;;
         esac ;;
esac'
  # A failure that says nothing about why is the failure this run could not read. The launcher case is run
  # again with an adb that answers the diagnostics, and the log has to carry the process, the resumed activity
  # and the logcat section - otherwise the next red run is exactly as unreadable as 48959088436 was.
  run "starts but never comes to the front, and the failure carries its reason" 1 'case "$1" in
  install) echo "Success" ;;
  logcat) echo "12-12 09:49:24.000 E AndroidRuntime: FATAL EXCEPTION: main"; echo "12-12 09:49:24.001 E AndroidRuntime: Process: app.sentrix, PID: 4242" ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      activity) echo "    topResumedActivity=ActivityRecord{1 u0 com.android.launcher3/.Launcher}" ;;
                      *) echo "  mCurrentFocus=Window{2 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'process: 4242' "$dir/out" && grep -q 'logcat' "$dir/out" && grep -q 'FATAL EXCEPTION' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: the failure names the process, the resumed activity and the crash"
  else
    echo "FAIL self-test: the failure printed no diagnostics"; sed -n '1,12p' "$dir/out"
  fi
  # A process that is gone with no Java crash in the main log is not the same finding as a crash, and the
  # difference is only visible in the crash buffer and the exit record. This case plants that silence and
  # asserts the log carries both.
  run "the process is gone with no Java crash, so the crash buffer and the exit record are read" 1 'case "$1" in
  install) echo "Success" ;;
  logcat) case "$2" in -b) echo "12-12 09:49:24.500 F libc: Fatal signal 11 (SIGSEGV) in tid 4242 (sentrix)" ;; *) echo "12-12 09:49:24.000 I ActivityManager: Start proc for app.sentrix" ;; esac ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) ;;
           dumpsys) case "$3" in
                      activity) case "${4:-}" in
                                  exit-info) echo "  ApplicationExitInfo #0: reason=CRASH pid=4242" ;;
                                  *) echo "    topResumedActivity=ActivityRecord{1 u0 com.android.launcher3/.Launcher}" ;;
                                esac ;;
                      *) echo "  mCurrentFocus=Window{2 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'crash buffer and the exit record' "$dir/out" && grep -q 'Fatal signal 11' "$dir/out" && grep -q 'ApplicationExitInfo' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: a silent death carries the crash buffer and the exit record"
  else
    echo "FAIL self-test: a silent death printed neither the crash buffer nor the exit record"; sed -n '1,14p' "$dir/out"
  fi
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ -n "${SELF_TEST:-}" ]; then self_test; exit $?; fi
[ -n "$APK" ] || cannot "no --apk given, so nothing was installed"
proof "$APK"
