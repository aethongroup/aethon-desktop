#!/usr/bin/env bash
# Proves, for each of the five products whose build writes icons into a tracked res directory, that the
# refusing step after the generator can actually fail - by running that workflow's own step body, not a copy.
#
# Three cases per product, all three against the step as it is written in its workflow:
#   1. a tree the generator did not touch: the step exits 0 and says PASS;
#   2. a committed icon the generator rewrote: the step exits non-zero, names the file, and carries ::error;
#   3. the res directory not in the checkout: the step exits non-zero and says COULD-NOT-RUN - never PASS.
#
# The set of products is NAMED rather than counted: a workflow in this list that lost its step fails, and a
# workflow carrying the step that is not in the list fails too, so the fleet growing is a deliberate act.
#
# usage: tools/ci/icon-tree-clean-step-fixture.sh
set -u
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root" || exit 1
fail=0; n=0
say() { printf '%s\n' "$*"; }

REQUIRED="eon-android-build ident-android lucid-build-android nur-android orion-android"

extract() { # $1 = workflow file; prints the icon-tree step's run body, dedented
  python3 - "$1" <<'PY'
import sys
lines = open(sys.argv[1]).read().splitlines()
start = None
for i, l in enumerate(lines):
    if l.strip().startswith('- name: The generator produced the icons this commit carries'):
        start = i; break
if start is None:
    sys.exit('no icon-tree-clean step in %s' % sys.argv[1])
b = None
for j in range(start, len(lines)):
    if lines[j].strip() == 'run: |':
        b = j + 1; break
if b is None:
    sys.exit('the icon-tree-clean step in %s has no run: |' % sys.argv[1])
end = len(lines)
for j in range(b, len(lines)):
    if lines[j].startswith('      - name:'):
        end = j; break
indent = len(lines[b]) - len(lines[b].lstrip())
print('\n'.join(l[indent:] if l.startswith(' ' * indent) else l.lstrip() for l in lines[b:end]))
PY
}

listed() { case " $(echo $REQUIRED) " in *" $1 "*) return 0 ;; *) return 1 ;; esac; }

sandbox() { # $1 = res dir to commit; prints the sandbox path
  local res="$1" d
  d=$(mktemp -d)
  ( cd "$d" || exit 1
    git init -q . && git config user.email t@t && git config user.name t
    mkdir -p "$res/mipmap-mdpi" "$(dirname tools/release/icon-tree-clean.sh)"
    cp "$root/tools/release/icon-tree-clean.sh" tools/release/icon-tree-clean.sh
    printf 'committed icon\n' > "$res/mipmap-mdpi/ic_launcher.png"
    mkdir -p "$res/drawable"
    printf 'committed mark\n' > "$res/drawable/splash_mark.png"
    git add -A && git commit -qm base )
  printf '%s' "$d"
}

for wf in .github/workflows/*.yml; do
  base=$(basename "$wf" .yml)
  grep -q 'The generator produced the icons this commit carries' "$wf" || continue
  n=$((n + 1))
  if ! listed "$base"; then
    say "FAIL $wf: this workflow carries the refusing step and is not in this fixture's REQUIRED list - add it, so a lost step is caught here"
    fail=1; continue
  fi
  body=$(mktemp)
  extract "$wf" > "$body" || { say "FAIL $wf: the step body could not be extracted"; fail=1; continue; }
  bash -n "$body" || { say "FAIL $wf: the step body is not valid shell"; fail=1; continue; }
  res=$(sed -n 's#.*icon-tree-clean\.sh \(.*\) 2>&1.*#\1#p' "$body" | head -1)
  if [ -z "$res" ]; then
    say "FAIL $wf: the step does not name its res directory as 'icon-tree-clean.sh <dir>', the shape this fixture reads"
    fail=1; continue
  fi
  sb=$(sandbox "$res")
  export GITHUB_STEP_SUMMARY="$sb/summary.txt"

  # 1. clean
  out=$( cd "$sb" && bash "$body" 2>&1 ); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q '^PASS'; then
    say "PASS $base: a tree the generator did not touch passes"
  else
    say "FAIL $base: a clean tree did not pass (exit $rc): $(printf '%s' "$out" | head -2 | tr '\n' ' ')"; fail=1
  fi

  # 2. a committed icon the generator rewrote
  printf 'regenerated icon\n' > "$sb/$res/mipmap-mdpi/ic_launcher.png"
  out=$( cd "$sb" && bash "$body" 2>&1 ); rc=$?
  if [ "$rc" != 0 ] && printf '%s' "$out" | grep -q 'ic_launcher.png' && printf '%s' "$out" | grep -q '::error'; then
    say "PASS $base: a rewritten committed icon fails the step, names the file, and carries ::error"
  else
    say "FAIL $base: a rewritten committed icon did not fail the step as it must (exit $rc): $(printf '%s' "$out" | head -3 | tr '\n' ' ')"; fail=1
  fi
  ( cd "$sb" && git checkout -q -- . )

  # 3. the res directory is not in the checkout
  mv "$sb/$res" "$sb/$res.moved"
  out=$( cd "$sb" && bash "$body" 2>&1 ); rc=$?
  if [ "$rc" != 0 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then
    say "PASS $base: a checkout without the res directory is COULD-NOT-RUN, never a pass"
  else
    say "FAIL $base: a missing res directory was not reported as could-not-run (exit $rc): $(printf '%s' "$out" | head -2 | tr '\n' ' ')"; fail=1
  fi
  rm -rf "$sb" "$body"
done

# The other direction: a named product that lost its step.
for base in $REQUIRED; do
  grep -q 'The generator produced the icons this commit carries' ".github/workflows/$base.yml" \
    || { say "FAIL $base: this fixture requires the refusing step and the workflow no longer has it"; fail=1; }
done

if [ "$fail" = 0 ]; then
  say "icon-tree-clean steps: $n workflow(s) behave - a clean tree passes, a rewritten icon fails by name, a missing tree is could-not-run"
  exit 0
fi
say "icon-tree-clean steps: at least one workflow does not behave as a refusing step"; exit 1
