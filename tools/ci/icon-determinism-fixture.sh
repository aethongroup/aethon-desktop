#!/usr/bin/env bash
# Prove the icon generators are deterministic, and prove the check can refuse.
#
# WHY. The launcher icons and opening marks are generated into a tracked res directory, so
# tools/release/icon-tree-clean.sh compares the committed bytes against the bytes a build produces.
# That comparison is only meaningful if the generator produces the same bytes twice. On 2026-12-30 the
# runner's ImageMagick was writing the moment of generation into every PNG (tIME plus date:create,
# date:modify and date:timestamp tEXt chunks), so no build could ever match its own commit. Run
# 52625409411's nur-regenerated-icons artifact is the evidence: 2094 bytes carrying
# IHDR cHRM bKGD tIME tEXt tEXt tEXt IDAT IEND, where the same generator outside the runner wrote
# IHDR cHRM bKGD IDAT IEND in 2356 bytes.
#
# The cases, in order, and each one is run even when an earlier one fails so the log carries the whole
# picture:
#   1. the generator runs twice, two seconds apart, and every PNG must be byte-identical
#   2. no generated PNG may carry a date or time chunk
#   3. a planted timestamped copy must be REFUSED BY NAME - the guard is proved, not assumed
#   4. the same planted copy, canonicalised, must pass - the fix is proved to be the thing that helps
#   5. when --artifact DIR is given, every PNG in DIR must pass the same check; that is how a real
#      failing run's own bytes are used as the failing case
#
# EXIT: 0 every case behaved; 1 a case failed; 3 the fixture could not run (no generator, no
# ImageMagick, no python3), which is never reported as a pass.
#
# usage: icon-determinism-fixture.sh [--artifact DIR]
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
gen="$root/nur-android-src/gate/adaptive.sh"
fg="$root/nur-android-src/branding/adaptive-foreground-1024.png"
bg="$root/nur-android-src/branding/adaptive-background-1024.png"
legacy="$root/nur-android-src/branding/icon-1024.png"
canon="$root/tools/release/png-canonical.sh"
artifact=""
[ "${1:-}" = "--artifact" ] && artifact=${2:-}

for f in "$gen" "$fg" "$bg" "$legacy" "$canon"; do
  [ -f "$f" ] || { echo "COULD-NOT-RUN: $f is not in this checkout, so the generator was not measured"; exit 3; }
done
command -v python3 >/dev/null || { echo "COULD-NOT-RUN: no python3, so the planted chunk could not be written"; exit 3; }
command -v "$(command -v magick || command -v convert)" >/dev/null || { echo "COULD-NOT-RUN: no ImageMagick, so nothing was generated"; exit 3; }

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fails=0
ok() { if [ "$1" = "$2" ]; then echo "PASS self-test: $3"; else echo "SELF-TEST FAIL: $3 (wanted $2, got $1)"; fails=$((fails + 1)); fi; }

# 1. the same bytes twice, two seconds apart
mkdir -p "$tmp/a" "$tmp/b"
bash "$gen" "$fg" "$bg" "$tmp/a" "$legacy" >"$tmp/a.log" 2>&1; rca=$?
sleep 2
bash "$gen" "$fg" "$bg" "$tmp/b" "$legacy" >"$tmp/b.log" 2>&1; rcb=$?
ok "$rca" 0 "the generator ran (first pass)"
ok "$rcb" 0 "the generator ran (second pass)"
same=$(diff -rq "$tmp/a" "$tmp/b" 2>&1 | wc -l | tr -d ' ')
ok "$same" 0 "two passes two seconds apart are the same bytes"
[ "$same" = 0 ] || diff -rq "$tmp/a" "$tmp/b" | head -5

# 2. no date or time chunk in anything generated
mapfile -t gen_pngs < <(find "$tmp/a" -name '*.png' | sort)
out=$(bash "$canon" --check "${gen_pngs[@]}" 2>&1); rc=$?
ok "$rc" 0 "no generated PNG carries a date or time chunk"
[ "$rc" = 0 ] || printf '%s\n' "$out" | head -5

# 3. a planted timestamped file is refused, by name
plant="$tmp/planted-ic_launcher_foreground.png"
cp "${gen_pngs[0]}" "$plant"
python3 - "$plant" <<'PY'
import struct, sys, zlib, time
p = sys.argv[1]
d = open(p, 'rb').read()
i = 8
while i < len(d):
    ln = struct.unpack('>I', d[i:i + 4])[0]
    if d[i + 4:i + 8] == b'IDAT':
        break
    i += 12 + ln
now = time.gmtime()
chunk = struct.pack('>I', 7) + b'tIME' + struct.pack('>HBBBBB', now.tm_year, now.tm_mon, now.tm_mday,
                                                      now.tm_hour, now.tm_min, now.tm_sec)
chunk += struct.pack('>I', zlib.crc32(chunk[4:]) & 0xffffffff)
open(p, 'wb').write(d[:i] + chunk + d[i:])
PY
out=$(bash "$canon" --check "$plant" 2>&1); rc=$?
ok "$rc" 1 "a planted tIME chunk is refused"
case "$out" in
  *planted-ic_launcher_foreground.png*) echo "PASS self-test: the refusal names the file it saw" ;;
  *) echo "SELF-TEST FAIL: the refusal did not name the file"; fails=$((fails + 1)) ;;
esac

# 4. canonicalising the planted copy is what makes it pass
bash "$canon" "$plant" >/dev/null 2>&1
bash "$canon" --check "$plant" >/dev/null 2>&1; rc=$?
ok "$rc" 0 "the canonicalised copy passes, so the fix is the thing that helps"

# 5. a real failing run's own bytes, when the caller has them
if [ -n "$artifact" ]; then
  [ -d "$artifact" ] || { echo "COULD-NOT-RUN: $artifact is not a directory"; exit 3; }
  mapfile -t art_pngs < <(find "$artifact" -name '*.png' | sort)
  [ "${#art_pngs[@]}" -gt 0 ] || { echo "COULD-NOT-RUN: $artifact holds no PNG, so nothing was measured"; exit 3; }
  out=$(bash "$canon" --check "${art_pngs[@]}" 2>&1); rc=$?
  ok "$rc" 1 "the artifact from the failing run is refused ($artifact)"
  printf '%s\n' "$out" | head -3
fi

if [ "$fails" = 0 ]; then echo "self-test: every case behaved"; exit 0; fi
echo "self-test: $fails case(s) failed"; exit 1
