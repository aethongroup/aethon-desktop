#!/usr/bin/env bash
set -euo pipefail
d=$(cd "$(dirname "$0")" && pwd)
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
cat > "$t/input" <<'ROWS'
01 100.25 100.50 mCurrentFocus=Window{fixture u0 com.aethon.refgate/.MainActivity}
02 100.50 100.75 mCurrentFocus=null
03 100.75 101.00 mCurrentFocus=Window{fixture  u0 another.example/.Activity}
04 101.00 101.25
ROWS
cat > "$t/expected" <<'ROWS'
1 250 500 mCurrentFocus=Window{fixture u0 com.aethon.refgate/.MainActivity}
2 500 750 mCurrentFocus=null
3 750 1000 mCurrentFocus=Window{fixture  u0 another.example/.Activity}
4 1000 1250
ROWS
awk -v u0=100 '{printf "%d %d %d\n", $1, ($2-u0)*1000, ($3-u0)*1000}' "$t/input" > "$t/old"
awk -v u0=100 -f "$d/stamp.awk" "$t/input" > "$t/new"
! cmp -s "$t/old" "$t/expected" || exit 1
cmp "$t/new" "$t/expected"
cut -d ' ' -f 1-3 "$t/new" | cmp - "$t/old"
for data in '' '01 100.25 missing' '01 100.50 100.25'; do
  rc=0
  printf '%s' "$data" | awk -v u0=100 -f "$d/stamp.awk" > "$t/invalid" || rc=$?
  test "$rc" = 3
done
echo 'focus proof: legacy drops focus; candidate preserves the exact suffix and all 3 timing fields, missing stays missing, invalid input exits 3'
