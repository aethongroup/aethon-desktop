#!/usr/bin/env bash
# A JOB THAT SOMETIMES HAS A TREE IS A JOB WHOSE STEPS FAIL FOR A REASON THAT IS NOT THEIRS.
#
# The publish job in cortex-desk-584.yml carried `if: inputs.publish == 'true'` on its checkout, so a proving run
# (publish=false) reached the steps below it with an empty workspace. Measured 2027-01-02: the steps that read the
# tree - `node -p require('./cortex/desk-src/package.json').version`, every `tools/release/...` call - die on a
# missing path, and the run page then reports the path instead of what the run measured. The checkout now runs on
# both paths (562 MB in 8.0-11.0s, measured on run 53288438678, so it is not expensive enough to skip), and a
# zero-cost assertion step right after it names a missing tree and a tree that is not this run's commit.
#
# This fixture is what keeps the guard from coming back: a step added back onto the checkout, or the assertion
# step removed, is refused. It parses no YAML on purpose - the runner this runs on does not install PyYAML, and a
# rule that cannot run is a rule nobody has. It reads the publish job's own lines by indentation instead.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
pass=0; fail=0
ok() { echo "  ok   $1"; pass=$((pass+1)); }
no() { echo "  FAIL $1"; fail=$((fail+1)); }

# measure <workflow file>  -> prints one line per finding, nothing when the job is as it should be
measure() {
  # A STEP NAME IS ON THE SAME LINE AS THE DASH, so the name is read BEFORE the dash is handled. The first version
  # of this read the dash first and skipped the rest of the line, so it reported the assertion step missing on the
  # tree that has it - a check that cries wolf on a correct file, caught by running it on the tree before trusting it.
  awk '
    /^  [a-z-]+:$/ { injob = ($0 == "  publish:") ; if (!injob) { next } }
    injob {
      if ($0 ~ /name: The tree this job reads is here/) seen_assert = 1
      if ($0 ~ /^      - /) {
        ischeckout = ($0 ~ /actions\/checkout@/)
        if (ischeckout) seen_checkout = 1
        next
      }
      if (ischeckout && $0 ~ /^        if:/) print "the publish job checkout carries a guard: " $0
    }
    END {
      if (!seen_checkout) print "the publish job has no checkout step at all"
      if (!seen_assert) print "the publish job has no step asserting its tree is present and at the commit of this run"
    }
  ' "$1"
}

wf="$repo/.github/workflows/cortex-desk-584.yml"
[ -f "$wf" ] || { echo "COULD-NOT-RUN: $wf does not exist, so the publish job was not read"; exit 3; }

out=$(measure "$wf")
if [ -z "$out" ]; then
  ok "the publish job checks out unconditionally and asserts the tree it reads"
else
  no "the publish job is not as it should be:"; printf '       %s\n' "$out"
fi

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

# CASE 1, THE DEFECT ITSELF: put the guard back on the checkout.
cp "$wf" "$tmp/guarded.yml"
python3 - "$tmp/guarded.yml" <<'PY'
import sys
p = sys.argv[1]
lines = open(p).read().split('\n')
# ANCHORED ON THE JOB, not on the first checkout in the file: this file has a checkout in three jobs, and the
# first version of this case planted the guard in the web job, where the rule does not look - so the case passed
# while proving nothing. Measured 2027-01-02 on the first run of this fixture.
job = next(n for n, l in enumerate(lines) if l == '  publish:')
i = next(n for n in range(job, len(lines)) if lines[n].strip() == '- uses: actions/checkout@v4')
lines.insert(i + 1, "        if: inputs.publish == 'true'")
open(p, 'w').write('\n'.join(lines))
PY
if [ -z "$(measure "$tmp/guarded.yml")" ]; then
  no "the rule passed a publish checkout that carries 'if: inputs.publish == true' planted on purpose, so it cannot see the guard it exists for"
else
  ok "the rule refuses a guarded publish checkout: $(measure "$tmp/guarded.yml" | head -1)"
fi

# CASE 2: the assertion step removed, which is the same defect one step later.
cp "$wf" "$tmp/noassert.yml"
grep -v 'name: The tree this job reads is here' "$tmp/noassert.yml" > "$tmp/noassert2.yml"
if [ -z "$(measure "$tmp/noassert2.yml")" ]; then
  no "the rule passed a publish job whose tree assertion was removed, so a missing tree would be silent again"
else
  ok "the rule refuses a publish job with no tree assertion"
fi

echo "publish-checkout-unconditional: $pass case(s) ok, $fail failed"
[ "$fail" = 0 ]
