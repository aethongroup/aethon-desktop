#!/usr/bin/env bash
# Planted cases for lint-sh-script-inputs.py. Run: bash tools/ci/lint-sh-script-inputs.test.sh
#
# Why this file exists: on 2026-12-25 run 51824421304 failed all eight product jobs on one line - a `script:`
# input read ${PIPESTATUS[0]}, and the emulator action runs that input with sh, where PIPESTATUS does not exist.
# These cases pin both directions: a bash-only line in a script input is refused, and the two honest ways to
# write one - POSIX, or an explicit `bash -c` - pass. A rule nobody has watched refuse is a rule on faith.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 2
LINT=tools/ci/lint-sh-script-inputs.py
pass=0
fail=0
say() { printf '%s\n' "$*"; }
ok() { pass=$((pass + 1)); say "PASS: $*"; }
no() { fail=$((fail + 1)); say "FAIL: $*"; }

# A tree with one local action that runs its script input with sh, the way .github/actions/android-emu does.
mktree() {
  local root="$1"
  mkdir -p "$root/.github/workflows" "$root/.github/actions/emu"
  cat > "$root/.github/actions/emu/action.yml" <<'YML'
name: emulator
runs:
  using: composite
  steps:
    - shell: bash
      run: |
        GATE_SH=$(mktemp); printf '%s' "$AETHON_EMU_GATE_SCRIPT" > "$GATE_SH"; sh "$GATE_SH"; rc=$?; exit $rc
YML
}

run_case() { # root allowlist -> prints exit code
  python3 "$LINT" --root "$1" --allowlist "$2" > /tmp/shlint-out.txt 2>&1
  echo $?
}

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
: > "$T/allow.txt"

# 1. PIPESTATUS in a script input, with no bash -c: refused, and the message names the action and the line.
mktree "$T/a"
cat > "$T/a/.github/workflows/w.yml" <<'YML'
jobs:
  one:
    steps:
      - uses: ./.github/actions/emu
        with:
          script: |
            set -u
            bash tools/release/gate/window-frame.sh --apk "$APK" 2>&1 | tee /tmp/frame.log
            rc=${PIPESTATUS[0]}
            exit $rc
YML
rc=$(run_case "$T/a" "$T/allow.txt")
if [ "$rc" = "1" ] && grep -q 'uses PIPESTATUS' /tmp/shlint-out.txt && grep -q 'script:` input to ./.github/actions/emu' /tmp/shlint-out.txt && grep -q 'run with sh' /tmp/shlint-out.txt; then
  ok "a script input that reads PIPESTATUS is refused, naming the action and how it runs it"
else
  no "PIPESTATUS was not refused as it should be (exit $rc): $(head -2 /tmp/shlint-out.txt | tr '\n' ' ')"
fi

# 2. The same body wrapped in bash -c: passes, because the caller asked for bash in the documented way.
cat > "$T/a/.github/workflows/w.yml" <<'YML'
jobs:
  one:
    steps:
      - uses: ./.github/actions/emu
        with:
          script: |
            bash -c 'set -u; bash gate.sh 2>&1 | tee /tmp/f; rc=${PIPESTATUS[0]}; exit $rc'
YML
rc=$(run_case "$T/a" "$T/allow.txt")
if [ "$rc" = "0" ]; then ok "the same body inside bash -c passes"; else no "a bash -c wrapper was refused (exit $rc): $(head -2 /tmp/shlint-out.txt | tr '\n' ' ')"; fi

# 3. POSIX only: passes.
cat > "$T/a/.github/workflows/w.yml" <<'YML'
jobs:
  one:
    steps:
      - uses: ./.github/actions/emu
        with:
          script: |
            bash gate.sh > /tmp/f 2>&1
            rc=$?
            cat /tmp/f
            exit $rc
YML
rc=$(run_case "$T/a" "$T/allow.txt")
if [ "$rc" = "0" ]; then ok "a POSIX body passes"; else no "a POSIX body was refused (exit $rc)"; fi

# 4. pipefail is refused too, because dash has no such option.
cat > "$T/a/.github/workflows/w.yml" <<'YML'
jobs:
  one:
    steps:
      - uses: ./.github/actions/emu
        with:
          script: |
            set -euo pipefail
            adb install app.apk
YML
rc=$(run_case "$T/a" "$T/allow.txt")
if [ "$rc" = "1" ] && grep -q 'uses pipefail' /tmp/shlint-out.txt; then ok "set -o pipefail in a script input is refused"; else no "pipefail was not refused (exit $rc)"; fi

# 5. Prose about a construct is not a construct: a comment that says "does not declare" is not `declare`.
cat > "$T/a/.github/workflows/w.yml" <<'YML'
jobs:
  one:
    steps:
      - uses: ./.github/actions/emu
        with:
          script: |
            # a class the manifest does not declare, and a pipe under pipefail that never mattered
            adb shell am start -n com.x/.Main
YML
rc=$(run_case "$T/a" "$T/allow.txt")
if [ "$rc" = "0" ]; then ok "a comment that mentions a construct is not a construct"; else no "prose in a comment was read as code (exit $rc): $(head -2 /tmp/shlint-out.txt | tr '\n' ' ')"; fi

# 6. The ratchet: one occurrence allowlisted passes, a second one in the same file is refused.
cat > "$T/a/.github/workflows/w.yml" <<'YML'
jobs:
  one:
    steps:
      - uses: ./.github/actions/emu
        with:
          script: |
            set -uo pipefail
            adb install app.apk
YML
printf '.github/workflows/w.yml 1 a reason\n' > "$T/allow1.txt"
rc=$(run_case "$T/a" "$T/allow1.txt")
if [ "$rc" = "0" ] && grep -q '^carried' /tmp/shlint-out.txt; then ok "an allowlisted file at its count is carried, not failed"; else no "an allowlisted file at its count failed (exit $rc)"; fi
cat > "$T/a/.github/workflows/w.yml" <<'YML'
jobs:
  one:
    steps:
      - uses: ./.github/actions/emu
        with:
          script: |
            set -uo pipefail
      - uses: ./.github/actions/emu
        with:
          script: |
            set -uo pipefail
YML
rc=$(run_case "$T/a" "$T/allow1.txt")
if [ "$rc" = "1" ]; then ok "a second occurrence in an allowlisted file is refused"; else no "a new occurrence in an allowlisted file passed (exit $rc)"; fi

# 7. A stale line is reported, so a fixed file loses its exemption.
cat > "$T/a/.github/workflows/w.yml" <<'YML'
jobs:
  one:
    steps:
      - uses: ./.github/actions/emu
        with:
          script: |
            rc=$?
            exit $rc
YML
rc=$(run_case "$T/a" "$T/allow1.txt")
if [ "$rc" = "1" ] && grep -q 'lower the ratchet' /tmp/shlint-out.txt; then ok "an allowlisted file that is fixed is reported so the line comes out"; else no "a stale allowlist line was not reported (exit $rc)"; fi

# 8. Nothing scanned is COULD-NOT-RUN, never a pass.
mkdir -p "$T/empty/.github/workflows"
rc=$(run_case "$T/empty" "$T/allow.txt")
if [ "$rc" = "3" ] && grep -q 'COULD-NOT-RUN' /tmp/shlint-out.txt; then ok "a tree with no script input exits 3, not 0"; else no "an empty tree did not say COULD-NOT-RUN (exit $rc)"; fi

# 9. The tree this file ships in: the rule holds there, with its allowlist. This is the case that makes the
#    rule-fixtures job a push-time refusal - a new bash-only script input reds the run that adds it.
if python3 "$LINT" > /tmp/shlint-tree.txt 2>&1; then
  ok "this repository's own script inputs pass: $(tail -1 /tmp/shlint-tree.txt)"
else
  no "this repository has a script input that cannot run under sh: $(grep '^FAIL' /tmp/shlint-tree.txt | head -3 | tr '\n' ' ')"
fi

say ""
say "$pass passed, $fail failed"
[ "$fail" = "0" ] || exit 1
