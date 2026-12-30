#!/usr/bin/env bash
# SELFTEST: every line this script prints starts with SELFTEST: so a planted case is never read as a verdict
# about the tree.
#
# Why: on 2026-12-21 derive-downloads.mjs called two functions it never imported and every run of the
# download page and feeds workflow died at that line - on a tag, on main, three runs - while `node --check`
# passed, because the file parses and the name only fails at run time. This runs the generator and asserts
# one thing: it gets past loading its own module. It does not assert that the generation succeeds, because
# the generator reads GitHub and a gate must not go red because GitHub was slow.
#
# The planted case removes the import in a copy of the tree and requires this check to go red, so the check
# itself is proven able to fail.
set -u
HERE="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
GEN=tools/release/derive-downloads.mjs

loads() {  # $1 = tree root, $2 = log file
  ( cd "$1" && timeout 60 node "$GEN" --out "$TMP/out" >"$2" 2>&1 )
  local rc=$?
  if grep -qE 'ReferenceError|SyntaxError|TypeError: .* is not a function|is not defined' "$2"; then
    echo "LOAD-FAILED rc=$rc"
    return 1
  fi
  echo "LOADED rc=$rc"
  return 0
}

echo "SELFTEST: case 1 - the tree as committed must get past loading its own module"
if loads "$REPO" "$TMP/clean.log"; then
  grep -m1 -E '^(link check|release list|depth:)' "$TMP/clean.log" | sed 's/^/SELFTEST:   first line it printed: /'
  echo "SELFTEST: PASS case 1"
else
  echo "SELFTEST:   $(grep -m1 -E 'ReferenceError|SyntaxError|is not defined' "$TMP/clean.log")"
  echo "SELFTEST: FAIL the committed tree cannot load the generator"
  exit 1
fi

echo "SELFTEST: case 2 - the same tree with the import removed must go red"
cp -a "$REPO/tools" "$TMP/tools"
python3 - "$TMP/$GEN" <<'PY'
import io,sys
p=sys.argv[1]
s=io.open(p,encoding='utf-8').read()
# THE LINE IS MATCHED BY ITS MODULE, NOT BY ITS NAMES. It gained two names on 2026-12-29 and this fixture kept
# asserting the old text, so from then on the planted case removed nothing, the copy loaded, and the fixture
# reported FAIL "the check stayed green on a tree that cannot load the generator" - a red about the fixture,
# printed as a red about the tree, for a day. Measured 2026-12-30 on main 89aa35d3d.
import re as _re
_m = _re.search(r"^import \{[^}]*\} from '\./depth-from-tree\.mjs';\n", s, _re.M)
assert _m, 'the depth-from-tree import this fixture removes is not in the file'
line=_m.group(0)
assert s.count(line)==1, 'the import this fixture removes is not in the file'
io.open(p,'w',encoding='utf-8').write(s.replace(line,''))
print('SELFTEST: removed the depth-from-tree import in the copy')
PY
if loads "$TMP" "$TMP/planted.log"; then
  echo "SELFTEST: FAIL the check stayed green on a tree that cannot load the generator"
  exit 1
fi
echo "SELFTEST:   $(grep -m1 -E 'ReferenceError|SyntaxError|is not defined' "$TMP/planted.log")"
echo "SELFTEST: PASS case 2 - the check sees the missing import"
echo "SELFTEST: ALL PASS - the generator loads, and this check would have stopped the freeze"
