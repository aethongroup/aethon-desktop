#!/usr/bin/env bash
# The stamp step must not fail a push because the tree was never built in that job.
#
# Measured 2026-12-25: the step "A web tree whose bytes changed carries a stamp that is that tree" failed on
# every push that touched cortex/site-src. Its own comment says that when the tree was not built, the product's
# guard answers COULD-NOT-RUN "and this step passes that verdict through", but the code set the step's exit code
# to 3 for that verdict, and GitHub counts any non-zero exit as a failure. So a correct cut went red, and the red
# read as "the cut is wrong" rather than "this job never built the tree".
#
# This fixture runs the step's own shell block, extracted from the workflow, with stubs: a guard that answers 3
# and trees that agree. Three cases:
#   1. the tree is unbuilt (guard 3) and the trees agree        -> the step passes, and says COULD-NOT-RUN
#   2. the tree is unbuilt (guard 3) and a tree's stamp is stale -> the step fails, so a real mismatch is not
#                                                                  masked by the guard's verdict
#   3. no web tree changed in this push                          -> the step passes and says so
set -uo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
wf="$root/.github/workflows/hygiene-checks.yml"
step="A web tree whose bytes changed carries a stamp that is that tree"

block=$(python3 - "$wf" "$step" <<'PY'
import sys
path, name = sys.argv[1], sys.argv[2]
lines = open(path, encoding='utf-8').read().split('\n')
start = None
for i, l in enumerate(lines):
    if l.strip() == '- name: ' + name:
        start = i
        break
if start is None:
    sys.exit('COULD-NOT-RUN: the step %r is not in %s, so this fixture measured nothing' % (name, path))
run = None
for j in range(start + 1, len(lines)):
    if lines[j].strip() == 'run: |':
        run = j
        break
    if lines[j].lstrip().startswith('- name: '):
        break
if run is None:
    sys.exit('COULD-NOT-RUN: the step %r has no run: | block' % name)
out = []
for l in lines[run + 1:]:
    if l.strip() and not l.startswith(' ' * 10):
        break
    out.append(l[10:] if l.strip() else '')
print('\n'.join(out).rstrip())
PY
) || { echo "$block"; exit 3; }

if [ -z "$block" ]; then
  echo "COULD-NOT-RUN: the step's shell block came back empty, so nothing was measured"
  exit 3
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/repo/cortex/site-src"

# A node that answers for the two scripts the step calls: the product's guard, and the tree stamp tool.
cat > "$tmp/bin/node" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  *guard-build-stamp.mjs*)
    echo "COULD-NOT-RUN: public/version.json is written by this build and is not in the tree, so the tree was not built here and the four places were not compared."
    exit 3 ;;
  *web-tree-stamp.mjs*)
    echo "web tree stamp: ${STUB_STAMP:-agrees}"
    exit "${STUB_STAMP_RC:-0}" ;;
  *) exit 0 ;;
esac
STUB
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/bin/npm"
chmod +x "$tmp/bin/node" "$tmp/bin/npm"

run_step() { # $1 = changed.txt contents, $2 = stamp rc, rest = env
  local changed="$1" rc="$2"
  printf '%s' "$changed" > "$tmp/repo/changed.txt"
  ( cd "$tmp/repo" && PATH="$tmp/bin:$PATH" STUB_STAMP_RC="$rc" bash -c "$block" )
}

bad=0
out=$(run_step 'cortex/site-src/public/index.html
' 0 2>&1); code=$?
if [ "$code" -ne 0 ] || ! printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then
  echo "FAIL: an unbuilt tree that agrees with itself must pass the step and say COULD-NOT-RUN - got exit $code"
  printf '%s\n' "$out" | sed 's/^/    /'
  bad=$((bad + 1))
else
  echo "ok   an unbuilt tree that agrees with itself passes, and the step says COULD-NOT-RUN"
fi

out=$(run_step 'cortex/site-src/public/index.html
' 1 2>&1); code=$?
if [ "$code" -ne 1 ]; then
  echo "FAIL: a stale stamp must still fail the step even when the guard answers 3 - got exit $code"
  printf '%s\n' "$out" | sed 's/^/    /'
  bad=$((bad + 1))
else
  echo "ok   a stale stamp still fails the step when the guard answers COULD-NOT-RUN"
fi

out=$(run_step '' 0 2>&1); code=$?
if [ "$code" -ne 0 ] || ! printf '%s' "$out" | grep -q 'no web tree changed'; then
  echo "FAIL: a push that touches no web tree must pass and say so - got exit $code"
  bad=$((bad + 1))
else
  echo "ok   a push that touches no web tree passes and says so"
fi

if [ "$bad" -ne 0 ]; then
  echo "FAIL: $bad case(s) - the stamp step does not pass a COULD-NOT-RUN verdict through"
  exit 1
fi
echo "PASS: 3 cases - an unbuilt tree passes and says COULD-NOT-RUN, a stale stamp still fails, no changed tree passes"
