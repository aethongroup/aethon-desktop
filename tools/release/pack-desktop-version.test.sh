#!/usr/bin/env bash
# THE SPLIT, PROVED BOTH WAYS.
#
#   1. the desktop number comes from the release, not from the served tree - the 2027-01-02 failure, where a
#      5.162.46 payload was packed with a 5.162.45 desktop because the served commit predated the bump;
#   2. the page is untouched - the served site tree keeps its bytes. Without this case the next reader can
#      "simplify" the split back into one source and the deadlock returns, silently, at the next bump.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$HERE/pack-desktop-version.sh"
pass=0; fail=0
ok() { if [ "$1" = "$2" ]; then pass=$((pass+1)); echo "  ok   $3"; else fail=$((fail+1)); echo "  FAIL $3 (got $1, wanted $2)"; fi; }
has() { case "$2" in *"$1"*) ok yes yes "$3" ;; *) ok no yes "$3" ;; esac; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp "$SCRIPT" "$tmp/script.orig"

# A served worktree as the pack has one: a page tree with bytes in it, and a desktop package carrying whatever
# the served commit carried.
plant() { # <desk version> <page marker>
  rm -rf "$tmp/served"; mkdir -p "$tmp/served/cortex/desk-src" "$tmp/served/cortex/site-src/public"
  printf '{"name":"cortex-desk","version":"%s"}\n' "$1" > "$tmp/served/cortex/desk-src/package.json"
  printf '%s\n' "$2" > "$tmp/served/cortex/site-src/public/index.html"
}

echo "the desktop number comes from this release, not from the served tree"
plant 5.162.45 "served page bytes"
out=$(bash "$SCRIPT" --served-root "$tmp/served" --desk-dir cortex/desk-src --want 5.162.46 2>&1); code=$?
ok "$code" 0 "exit 0"
has "said 5.162.45; this release is 5.162.46" "$out" "names what the served tree said and what the release is"
ok "$(jq -r .version "$tmp/served/cortex/desk-src/package.json")" "5.162.46" "the desktop package now carries the release's number"

echo "and the page keeps the bytes the served tree had"
ok "$(cat "$tmp/served/cortex/site-src/public/index.html")" "served page bytes" "the served page is untouched"
has "" "$(find "$tmp/served/cortex/site-src" -newer "$tmp/script.orig" -type f 2>/dev/null)" "nothing under the page tree was written"

echo "a served tree that already carries the release's number is left alone"
plant 5.162.46 "served page bytes"
before=$(md5sum "$tmp/served/cortex/desk-src/package.json" | cut -d' ' -f1)
out=$(bash "$SCRIPT" --served-root "$tmp/served" --desk-dir cortex/desk-src --want 5.162.46 2>&1); code=$?
ok "$code" 0 "exit 0"; has "already says 5.162.46" "$out" "says it was already right"
ok "$(md5sum "$tmp/served/cortex/desk-src/package.json" | cut -d' ' -f1)" "$before" "the file was not rewritten"

echo "a served tree with no desktop package is refused rather than guessed at"
rm -f "$tmp/served/cortex/desk-src/package.json"
out=$(bash "$SCRIPT" --served-root "$tmp/served" --desk-dir cortex/desk-src --want 5.162.46 2>&1); code=$?
ok "$code" 1 "exit 1"; has "carries no cortex/desk-src/package.json" "$out" "names the file it could not find"

echo "a served worktree that is not there is could-not-run, not a pass"
out=$(bash "$SCRIPT" --served-root "$tmp/nowhere" --desk-dir cortex/desk-src --want 5.162.46 2>&1); code=$?
ok "$code" 3 "exit 3"; has "is not a directory" "$out" "says it could not look"

echo "-- planted fault: the write removed, so the served number is left in place"
python3 - "$SCRIPT" <<'PLANT'
import sys
p = sys.argv[1]; s = open(p).read()
old = 'mv "$TMP" "$PKG"\n'
assert old in s, "the write this fault plants on has moved"
open(p, 'w').write(s.replace(old, '', 1))
PLANT
plant 5.162.45 "served page bytes"
out=$(bash "$SCRIPT" --served-root "$tmp/served" --desk-dir cortex/desk-src --want 5.162.46 2>&1); code=$?
got=$(jq -r .version "$tmp/served/cortex/desk-src/package.json")
if [ "$got" = "5.162.46" ]; then echo "  FAIL the fault was not caught (a .45 desktop still shipped as .46)"; fail=$((fail+1)); else echo "  ok   the fault is caught (the desktop still reads $got)"; pass=$((pass+1)); fi
cp "$tmp/script.orig" "$SCRIPT"; chmod +x "$SCRIPT"

echo; echo "pack-desktop-version: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
