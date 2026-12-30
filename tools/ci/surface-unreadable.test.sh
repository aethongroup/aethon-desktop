#!/usr/bin/env bash
# The unreadable-set gate's four paths, driven by fixtures, because the growth path cannot be waited for.
#
# WHY THIS EXISTS. The gate reds when a surface that could not be read is not in the recorded set. That is the one
# path that matters and the one path a real run almost never takes: on 2026-12-30 the run that was supposed to
# prove it never reached the comparison, because an earlier step in the same workflow was red for another
# repository's real drift (datum-tv served bytes this repository does not commit). A verdict nobody can reach is
# not proved, so the four paths are driven here with a fixture table and a fixture record.
#
# The four: the set holds (green); a new unreadable surface (red, and it is NAMED); a surface that recovered
# (green, and the record is rewritten to match); and the two unmeasured paths - no table at all, and no record
# without --write - which must exit 3 rather than pass.
set -uo pipefail
cd "$(dirname "$0")/../.."
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
bad=0

table () { # $1 = extra unreadable surface name or empty
  {
    echo '| surface | live build id | commit | workflow run | verdict |'
    echo '| --- | --- | --- | --- | --- |'
    echo '| s-one | v1 | abc123 | 12 (w.yml) | pass |'
    echo '| s-two | unreadable: no host read | - | - | could-not-run |'
    if [ -n "${1:-}" ]; then echo "| $1 | unreadable: no host read | - | - | could-not-run |"; fi
  } > "$TMP/table.txt"
}

run () { # $1 want exit, $2 label, rest: args
  local want="$1" label="$2"; shift 2
  local out rc
  out=$(node tools/ci/surface-unreadable.mjs "$@" 2>&1); rc=$?
  if [ "$rc" = "$want" ]; then
    echo "ok    $label: exit $rc"
  else
    echo "FAIL  $label: exit $rc, wanted $want"
    printf '%s\n' "$out" | sed 's/^/        /'
    bad=$((bad + 1))
  fi
  LAST="$out"
}

# 1. the set holds
table
echo '{"unreadable":["s-two"]}' > "$TMP/base.json"
run 0 'the set holds, and the run is green' --table "$TMP/table.txt" --baseline "$TMP/base.json"
case "$LAST" in *'the set holds'*) ;; *) echo "FAIL  the green run did not say the set holds"; bad=$((bad + 1));; esac

# 2. a new unreadable surface reds, and is named
table s-new
run 1 'a surface that could not be read and is not in the record reds the run' --table "$TMP/table.txt" --baseline "$TMP/base.json"
case "$LAST" in *'NEW: s-new'*) ;; *) echo "FAIL  the red run did not name s-new as NEW"; bad=$((bad + 1));; esac

# 3. a surface that recovered is green, and the record is rewritten
table
echo '{"unreadable":["s-two","s-old"]}' > "$TMP/base.json"
run 0 'a surface that recovered is green' --table "$TMP/table.txt" --baseline "$TMP/base.json" --write
if grep -q 's-old' "$TMP/base.json"; then echo "FAIL  the record still lists the recovered surface after --write"; bad=$((bad + 1)); else echo "ok    the record was rewritten to the set that holds"; fi

# 4. a short table is refused when the declared list is given
cat > "$TMP/declared.json" <<'JSON'
{ "surfaces": [ { "surface": "s-one" }, { "surface": "s-two" }, { "surface": "s-three" } ] }
JSON
table
echo '{"unreadable":["s-two"]}' > "$TMP/base.json"
run 3 'a table that does not cover the declared surfaces is unmeasured, not a baseline' --table "$TMP/table.txt" --baseline "$TMP/base.json" --declared "$TMP/declared.json"
case "$LAST" in *'Missing: s-three'*) ;; *) echo "FAIL  the refusal did not name the missing surface"; bad=$((bad + 1));; esac
# and the same table passes once the declared list it covers is the one it is held against
cat > "$TMP/declared-two.json" <<'JSON'
{ "surfaces": [ { "surface": "s-one" }, { "surface": "s-two" } ] }
JSON
run 0 'the same table covers a declared list of two, and the set holds' --table "$TMP/table.txt" --baseline "$TMP/base.json" --declared "$TMP/declared-two.json"

# 5. the unmeasured paths exit 3, never 0
run 3 'no table at all is unmeasured, not green' --table "$TMP/nothing.txt" --baseline "$TMP/base.json"
rm -f "$TMP/missing.json"
run 3 'no record and no --write is unmeasured, not green' --table "$TMP/table.txt" --baseline "$TMP/missing.json"

if [ "$bad" -eq 0 ]; then echo "self-test: 5 paths hold"; exit 0; fi
echo "self-test: $bad check(s) failed"
exit 1
