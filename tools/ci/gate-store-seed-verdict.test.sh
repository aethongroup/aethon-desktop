#!/usr/bin/env bash
# THE STEP'S NAME IS THE ASSERTION. "The gate store holds this tree's page, or it is seeded from it" passed on
# run 52621935864 while the store served eb4edb39 and the tree built 7b25b715 - the script printed both digests
# and the step exited 0, so a green step claimed a state its own output denied. This fixture pins the mapping
# from a decision to an exit code, and it fails on the tree before --require-current existed: there was no way
# to say "a stale store fails this step".
#
#   bash tools/ci/gate-store-seed-verdict.test.sh [path-to-gate-store-seed.py]
set -uo pipefail
HERE=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPT="${1:-$HERE/tools/release/gate-store-seed.py}"
fails=0
say() { printf '%s %s\n' "$1" "$2"; }

python3 - "$SCRIPT" <<'PY'
import importlib.util, sys
path = sys.argv[1]
spec = importlib.util.spec_from_file_location('seed', path)
mod = importlib.util.module_from_spec(spec)
try:
    spec.loader.exec_module(mod)
except Exception as exc:
    print('BAD  the script could not be loaded: %s' % exc); raise SystemExit(1)
if not hasattr(mod, 'verdict'):
    print('BAD  the script has no verdict(): a stale store cannot be made to fail the step that names it')
    raise SystemExit(1)
cases = [
    ('current', True, 0), ('current', False, 0),
    ('disabled', True, 3), ('disabled', False, 0),
    ('could-not-run', True, 3), ('could-not-run', False, 3),
    ('seed', True, 0),
]
bad = 0
for kind, req, want in cases:
    got = mod.verdict(kind, req)
    if got != want:
        bad += 1
        print('BAD  verdict(%r, require_current=%r) = %r, wanted %r' % (kind, req, got, want))
    else:
        print('ok   verdict(%r, require_current=%r) = %r' % (kind, req, got))
raise SystemExit(1 if bad else 0)
PY
rc=$?
if [ "$rc" -ne 0 ]; then
  say FAIL "the mapping does not hold - a step named 'the gate store holds this tree's page' can pass on a store that does not"
  exit 1
fi
say PASS "a stale store fails the step that claims it is current, and a caller that only asked what the store serves still gets a report"
