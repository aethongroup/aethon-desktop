#!/usr/bin/env bash
# THE FUNCTION THAT SAYS "COULD NOT RUN" MUST NOT DIE WRITING ITS OWN SENTENCE.
#
# Measured 2026-12-30 on run 52623306778: almahdy-android-src/gate/run.sh reads STORE_KIND inside verdict()
# (the line that writes `store_kind=` into ev/verdict.txt) but assigned it only in the main body, far below.
# fatal() calls verdict(), and fatal() runs at device setup - above that assignment - so under `set -u` the
# report died with "run.sh: line 567: STORE_KIND: unbound variable" and ev/verdict.txt stopped at `store=`
# with no store_kind, no commit and no counts. The app was fine; the gate's report of it was not.
#
# This fixture drives the real script down that path: the shared launch helper answers the boot wait, an APK
# exists, and device-setup.sh fails - which is fatal()'s own call site - with ALMAHDY_STORE_KIND unset. On the
# tree before the fix the verdict file is truncated and this test fails; after it, the file is complete.
#
#   bash tools/ci/almahdy-verdict-survives-early-fatal.test.sh [path-to-run.sh]
set -uo pipefail
HERE=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPT="${1:-$HERE/almahdy-android-src/gate/run.sh}"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fails=0
say() { printf '%s %s\n' "$1" "$2"; }

mkdir -p "$T/almahdy-android-src/gate" "$T/gate-common" "$T/tools/release/gate" "$T/tools/ci" "$T/bin"
cp "$SCRIPT" "$T/almahdy-android-src/gate/run.sh"
# The shared helper: the boot wait answers, so the run reaches device setup. It stands in for the helper,
# never for the script under test.
cat > "$T/gate-common/launch-app.sh" <<'STUB'
#!/usr/bin/env bash
aethon_wait_for_boot() { return 0; }
aethon_launch() { return 0; }
STUB
# The instrument check and the device setup: present, and the device setup is the failure this fixture wants.
printf '#!/usr/bin/env bash\nexit 0\n' > "$T/tools/ci/require-binaries.sh"
printf '#!/usr/bin/env bash\nexit 1\n' > "$T/tools/release/gate/device-setup.sh"
printf '#!/usr/bin/env bash\nexit 0\n' > "$T/bin/adb"
printf 'not really an apk' > "$T/Almahdy-Android-1.0.50-release.apk"
chmod +x "$T/gate-common/launch-app.sh" "$T/tools/ci/require-binaries.sh" \
         "$T/tools/release/gate/device-setup.sh" "$T/bin/adb"

out=$(cd "$T" && env -u ALMAHDY_STORE_KIND PATH="$T/bin:$PATH" \
  ALMAHDY_VERSION=1.0.50 ALMAHDY_VERSION_CODE=10050 VCODE=10050 UPGRADE_PROOF=0 PREV_VER=1.0.49 \
  SITE=https://almahdy-store.pages.dev GITHUB_SHA=deadbeef GITHUB_REPOSITORY=aethongroup/aethon-desktop \
  EMU_MEMORY=3072 \
  bash almahdy-android-src/gate/run.sh 2>&1)
rc=$?

if [ "$rc" = 3 ]; then say "ok  " "an early fatal exits 3, the code the workflow reads as could-not-run"
else fails=$((fails+1)); say FAIL "an early fatal exited $rc, not 3"; fi
if grep -q 'unbound variable' <<<"$out"; then
  fails=$((fails+1)); say FAIL "the gate died in its own report: $(grep -m1 'unbound variable' <<<"$out")"
else say "ok  " "no unbound-variable death in the gate's own report"; fi

V="$T/ev/verdict.txt"
if [ -f "$V" ]; then say "ok  " "the verdict file exists"; else fails=$((fails+1)); say FAIL "no verdict file was written"; fi
for key in 'verdict=' 'store_kind=' 'commit=' 'passed=' 'failed=' 'could_not_run=' 'rows_total='; do
  if grep -q "^$key" "$V" 2>/dev/null; then say "ok  " "the verdict carries $key"
  else fails=$((fails+1)); say FAIL "the verdict carries no $key - the write stopped early"; fi
done
if grep -qx 'store_kind=unknown' "$V" 2>/dev/null; then say "ok  " "with ALMAHDY_STORE_KIND unset the store kind reads unknown instead of killing the write"
else fails=$((fails+1)); say FAIL "store_kind is not 'unknown' with the variable unset"; fi
if grep -qx 'verdict=COULD-NOT-RUN' "$V" 2>/dev/null; then say "ok  " "the verdict says could-not-run, not failed: this machine could not measure"
else fails=$((fails+1)); say FAIL "the verdict is not could-not-run"; fi

if [ "$fails" -ne 0 ]; then
  echo "--- the verdict file as it was left:"; head -20 "$V" 2>/dev/null
  say FAIL "$fails case(s) above"
  exit 1
fi
say PASS "an early fatal writes a complete verdict - store_kind, the commit, the counts - and exits 3"
