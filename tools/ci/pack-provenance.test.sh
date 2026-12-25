#!/usr/bin/env bash
# A PROVENANCE RECORD MUST PROVE WHICH PACK IT DESCRIBES, AND SOMETHING MUST ASK.
#
# Measured 2026-12-25: LUCID's 104 records were byte-identical between 1.10.157 and 1.10.161 while the packs
# themselves changed - 1.10.161 adds one key, present in 50 of 104 locale packs. Every reader that summed those
# records reported the same five numbers for two different tables, and one of them printed "same version, same
# table" beside a table that had changed. The records now carry pack_sha256, and --check refuses one that does
# not match its pack.
#
# The second half is the part that decays: a check nobody runs is a manifest. Nothing in this repository called
# pack-provenance.py, so a stale record would have waited for a person to notice. This fixture is the caller.
#
# Three cases, and the third is the one that makes the other two mean anything:
#   (a) the tool's own fixtures pass, including a pack edited after its record was written;
#   (b) --check exits 0 on every real packs directory in the tree, and a directory that is missing is
#       COULD-NOT-RUN rather than a pass;
#   (c) a record stamped for different bytes makes --check exit 1 and names the record - the must-refuse.
#
# Exit 0 when all hold, 1 when one does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
TOOL="$ROOT/tools/i18n/pack-provenance.py"

if [ ! -f "$TOOL" ]; then
  echo "COULD-NOT-RUN: no pack-provenance.py at $TOOL, so this fixture measured nothing"
  exit 3
fi

# (a) the tool's own fixtures
out=$(python3 "$TOOL" --fixtures 2>&1)
if [ $? -ne 0 ]; then
  echo "FAIL: pack-provenance.py --fixtures did not pass"
  printf '%s\n' "$out" | tail -8 | sed 's/^/    /'
  exit 1
fi
echo "ok   tool fixtures pass"

# (b) every real packs directory in this tree. A product whose packs directory is absent is not a pass.
dirs=(
  "ident-web:i18n"
  "lucid-web:i18n"
  "cortex/desk-src/app:i18n"
  "cortex/site-src/public:i18n"
  "prism/desk-src/app:i18n"
  "stash-android-src/app/assets:locales"
)
bad=0
for spec in "${dirs[@]}"; do
  tree=${spec%%:*}
  packs=${spec##*:}
  if [ ! -d "$ROOT/$tree/$packs" ]; then
    echo "COULD-NOT-RUN: $tree/$packs is not in this tree, so its records were not checked. A directory that moved must not read as a pass."
    exit 3
  fi
  out=$(python3 "$TOOL" --root "$ROOT/$tree" --packs "$packs" --check 2>&1)
  rc=$?
  if [ $rc -ne 0 ]; then
    bad=$((bad + 1))
    echo "FAIL: $tree/$packs - a record cannot prove which pack it describes (exit $rc)"
    printf '%s\n' "$out" | sed 's/^/    /'
  else
    echo "ok   $tree/$packs - $(printf '%s' "$out" | head -1)"
  fi
done
if [ "$bad" -gt 0 ]; then
  echo "FAIL: $bad packs directories carry records that cannot prove what they describe. Run: python3 tools/i18n/pack-provenance.py --root <tree> --packs <dir> --write"
  exit 1
fi

# (c) the must-refuse: a record stamped for bytes its pack no longer has
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
printf '%s' '{"a":"A","b":"B"}' > "$tmp/en.json"
printf '%s' '{"a":"أ","b":"ب"}' > "$tmp/ar.json"
if ! python3 "$TOOL" --root "$tmp" --packs . --write >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: the fixture tree could not be written, so the must-refuse case was never built"
  exit 3
fi
if ! python3 "$TOOL" --root "$tmp" --packs . --check >/dev/null 2>&1; then
  echo "FAIL: a record just stamped for these bytes was refused, so the check cannot pass and this fixture proves nothing"
  exit 1
fi
printf '%s' '{"a":"أ","b":"ب","c":"ج"}' > "$tmp/ar.json"
out=$(python3 "$TOOL" --root "$tmp" --packs . --check 2>&1)
rc=$?
if [ $rc -ne 1 ]; then
  echo "FAIL: a pack edited after its record was written was not refused (exit $rc, wanted 1)"
  printf '%s\n' "$out" | sed 's/^/    /'
  exit 1
fi
case "$out" in
  *"refused, not summed"*) echo "ok   a stale record is refused and named" ;;
  *) echo "FAIL: the check exited 1 without naming the stale record"
     printf '%s\n' "$out" | sed 's/^/    /'; exit 1 ;;
esac

echo "PASS: every record proves which pack it describes, and a stale one is refused"
