#!/usr/bin/env bash
# THE GATE REACHES A VERDICT WITH NOTHING IN ITS ENVIRONMENT.
#
# Why (main's instruction, 2026-12-22): three runs in one gate died on their own plumbing after the measurement had
# succeeded - "NET_DETAIL: unbound variable", then "RC: unbound variable" - and every one was the same shape: a value read
# before it exists. A check that dies on its own plumbing is indistinguishable from a check that failed, so the crash is
# made impossible to ship rather than fixed a fourth time: the gate script is run under `set -u` with an EMPTY environment
# and a stubbed device, and the test fails if it does not reach a verdict line.
#
# What it does NOT prove: that the verdict is right. That is airplane.sh's own self-test, which decides pass, refuse and
# could-not-run from a log and a screenshot. This test proves only that the script gets far enough to decide anything.
set -uo pipefail

GATE=${1:-almahdy-android-src/gate/airplane.sh}
[ -f "$GATE" ] || { echo "FAIL: no gate script at $GATE"; exit 1; }

T=$(mktemp -d) || exit 1
trap 'rm -rf "$T"' EXIT
n=0; fail=0
ok() { n=$((n+1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }

mkdir -p "$T/bin"
# A device that answers everything the gate asks, so every path inside it runs: the warm-up, the launch, the screenshot
# and the three lines it reads back. The screenshot is a real 4x4 PNG so `shot` has something to count.
python3 - "$T/bin/adb" <<'PY'
import sys, zlib, struct
png = ("\x89PNG\r\n\x1a\n").encode()
def chunk(t, d):
    return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
ihdr = chunk(b"IHDR", struct.pack(">IIBBBBB", 4, 4, 8, 2, 0, 0, 0))
raw = b"".join(b"\x00" + bytes([255, 0, 0] * 4) for _ in range(4))
idat = chunk(b"IDAT", zlib.compress(raw))
png += ihdr + idat + chunk(b"IEND", b"")
open(sys.argv[1] + ".png", "wb").write(png)
script = r'''#!/usr/bin/env bash
case "$*" in
  *"dumpsys connectivity"*) echo "Active default network: 101"; exit 0 ;;
  *"settings get global airplane_mode_on"*) echo "1"; exit 0 ;;
  *"dumpsys wifi"*) echo "Wi-Fi is disabled"; exit 0 ;;
  *"cat /proc/uptime"*) echo "214.55 100.0"; exit 0 ;;
  *"ping -c"*) echo "DOWN"; exit 0 ;;
  *"logcat -d"*) printf 'I/ALMAHDY: page build "build=almahdy-1.0.49 start, bridge=object"\nI/ALMAHDY: offline first load: -2 net::ERR_INTERNET_DISCONNECTED\nI/ALMAHDY: bundled shell: serving the page this APK carries for https://almahdy-store.pages.dev/\n'; exit 0 ;;
  *"exec-out screencap"*) cat "'"$T"'/bin/adb.png"; exit 0 ;;
  *"install"*) exit 0 ;;
  *"uninstall"*|*"am force-stop"*|*"am start"*|*"logcat -c"*) exit 0 ;;
esac
exit 0
'''
script = script.replace("'\"$T\"'", sys.argv[1].rsplit("/", 1)[0])
open(sys.argv[1], "w").write(script)
PY
chmod +x "$T/bin/adb"
# A colour counter that answers the way ImageMagick would, so the pass path is reachable without ImageMagick installed.
printf '#!/bin/sh\ncase "$*" in *identify*) echo 4211 ;; *) exit 0 ;; esac\n' > "$T/bin/magick"
chmod +x "$T/bin/magick"
printf 'x' > "$T/fake.apk"

run_case() {  # $1 case name -> sets OUT, RC
  local case=$1
  OUT=$(cd "$T" && env -i PATH="$T/bin:/usr/bin:/bin" HOME="$T" bash "$OLDPWD/$GATE" \
        --case "$case" --apk "$T/fake.apk" --version 1.0.49 --out "$T/ev" 2>&1)
  RC=$?
}

for case in cached first; do
  OLDPWD=$(pwd); run_case "$case"
  ok "$case: reaches a verdict with an empty environment" 'grep -qE "^(PASS|FAIL|COULD-NOT-RUN):" <<<"$OUT"'
  ok "$case: does not die on an unset variable" '! grep -q "unbound variable" <<<"$OUT"'
  ok "$case: exits with a verdict code, not a shell error" '[ "$RC" = 0 ] || [ "$RC" = 1 ] || [ "$RC" = 3 ]'
done

# And the same with the device answering nothing at all, which is where the diagnostic block runs. The wait knob is set
# here only to keep the suite quick - the empty-environment cases above are the ones that prove the script needs nothing.
printf '#!/bin/sh\nexit 0\n' > "$T/bin/adb"; chmod +x "$T/bin/adb"
export AIRPLANE_WARM_WAIT=3
for case in cached first; do
  OLDPWD=$(pwd); run_case "$case"
  ok "$case: a silent device still reaches a verdict" 'grep -qE "^(PASS|FAIL|COULD-NOT-RUN):" <<<"$OUT"'
  ok "$case: a silent device does not die on an unset variable" '! grep -q "unbound variable" <<<"$OUT"'
done

if [ "$fail" = 0 ]; then echo "airplane-no-unset self-test: $n passed"; exit 0; fi
echo "airplane-no-unset self-test: FAILED ($fail of $n)"; exit 1
