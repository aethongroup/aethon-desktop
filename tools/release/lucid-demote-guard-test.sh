#!/usr/bin/env bash
# The demote step's three branches, run from the workflow's own text.
#
# "A release whose bytes are not this run's build goes back to draft" is the only thing that pulls a
# bad asset off a public release. It used to run `gh release edit ... --draft=true || true` with no
# GH_TOKEN in the step and none in the job: gh could not authenticate, the call failed every time, and
# `|| true` swallowed it - so the step did nothing and said nothing. A wrapper lane's lint found the
# missing token; this proves the three branches now behave, by extracting the run block from the
# workflow rather than copying it here, so the test cannot drift from what ships.
#
# usage: tools/release/lucid-demote-guard-test.sh [workflow]
# Exit 0 all three branches held, 1 one did not, 3 the block could not be extracted.
set -uo pipefail

WF="${1:-.github/workflows/lucid-build-android.yml}"
[ -f "$WF" ] || { echo "COULD-NOT-MEASURE no workflow at $WF"; exit 3; }

block="$(awk '
  /- name: A release whose bytes are not this run.s build goes back to draft/ {inside=1; next}
  inside && /^      - name:/ {exit}
  inside {print}
' "$WF")"
[ -n "$block" ] || { echo "COULD-NOT-MEASURE the demote step is not in $WF, so nothing was checked"; exit 3; }
# Drop the YAML header lines up to and including `run: |`, then de-indent the script.
script="$(printf '%s\n' "$block" | sed -n '/^        run: |/,$p' | tail -n +2 | sed 's/^          //')"
[ -n "$script" ] || { echo "COULD-NOT-MEASURE the demote step carries no run block"; exit 3; }

# The two expressions the workflow substitutes. Anything left unsubstituted would fail in a way that
# looks like a product failure, so substitute both and say so if either is missing from the text.
case "$script" in
  *'${{ inputs.tag }}'*) ;;
  *) echo "COULD-NOT-MEASURE the run block no longer names \${{ inputs.tag }}, so this test would be checking something else"; exit 3 ;;
esac
# sed, not parameter expansion: `${{ ... }}` inside ${var//pat/rep} ends the substitution at the first
# `}}` and quietly leaves the expression in the text, which made two of these cases test nothing.
script="$(printf '%s\n' "$script" | sed -e 's|\${{ inputs.tag }}|lucid-android-v9.9.9|g' -e 's|\${{ github.repository }}|aethongroup/aethon-desktop|g')"
case "$script" in
  *'${{'*) echo "COULD-NOT-MEASURE a workflow expression survived substitution, so the script under test is not the script that ships"; exit 3 ;;
esac

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"

ok=0; bad=0
run_case() { # name expected_exit env_token stub_exit
  local name="$1" want="$2" token="$3" stub_exit="$4"
  cat > "$tmp/bin/gh" <<EOF
#!/usr/bin/env bash
echo "gh \$*" >> "$tmp/calls.txt"
exit $stub_exit
EOF
  chmod +x "$tmp/bin/gh"
  : > "$tmp/calls.txt"
  local out rc
  out="$(env -u GH_TOKEN ${token:+GH_TOKEN=$token} PATH="$tmp/bin:$PATH" bash -c "$script" 2>&1)"; rc=$?
  if [ "$rc" != "$want" ]; then
    echo "FAIL  $name: exit $rc, wanted $want"; printf '%s\n' "$out" | sed 's/^/      /' | head -5; bad=$((bad+1)); return
  fi
  printf '%s' "$out" > "$tmp/out.txt"
  case "$name" in
    no-token)
      grep -q 'RELEASE_TOKEN is not set' "$tmp/out.txt" || { echo "FAIL  $name: did not name the missing secret"; bad=$((bad+1)); return; }
      grep -q 'still published' "$tmp/out.txt" || { echo "FAIL  $name: did not say the release was left published"; bad=$((bad+1)); return; }
      [ -s "$tmp/calls.txt" ] && { echo "FAIL  $name: called gh with no token to authenticate with"; bad=$((bad+1)); return; } ;;
    demote-refused)
      grep -q 'demote of lucid-android-v9.9.9 was refused' "$tmp/out.txt" || { echo "FAIL  $name: did not name the tag it failed to demote"; bad=$((bad+1)); return; }
      grep -q 'left published' "$tmp/out.txt" || { echo "FAIL  $name: did not say the release was left published"; bad=$((bad+1)); return; } ;;
    demote-ok)
      grep -q 'release edit lucid-android-v9.9.9' "$tmp/calls.txt" || { echo "FAIL  $name: did not call gh release edit for the tag"; bad=$((bad+1)); return; }
      grep -q -- '--draft=true' "$tmp/calls.txt" || { echo "FAIL  $name: called gh without --draft=true"; bad=$((bad+1)); return; } ;;
  esac
  echo "ok    $name"
  ok=$((ok+1))
}

run_case no-token        1 ""       0
run_case demote-refused  1 "tok"    1
run_case demote-ok       0 "tok"    0

if [ "$bad" -eq 0 ]; then echo "lucid-demote-guard-test: PASS ($ok cases against $WF)"; exit 0; fi
echo "lucid-demote-guard-test: FAIL ($bad of $((ok+bad)) cases against $WF)"; exit 1
