# Writing a gate

Rules for the scripts in this tree that put a build on a device and judge it. They exist because each
one of them has been broken in the same three ways, and every break printed a verdict the run had not
earned.

## 1. A check may not use a failed read as a verdict

`dumpsys`, `logcat`, `pm`, `uiautomator dump` and every other probe are the instrument, not the app. When
one of them cannot be read, the row says **NOT MEASURED** with the instrument's own words, and the run is
not a verdict on the app either way.

    adb shell dumpsys window 2>/dev/null | grep -qi "Application Not Responding" \
      && fail "an ANR dialog is on screen" || note "no ANR"        # WRONG

A dead adb takes the false branch and the gate prints "no ANR": the app is cleared by a probe that never
looked. Read first, assert second, and let the read say whether it happened:

    if read_out adb_t shell dumpsys window; then
      printf '%s\n' "$READ_OUT" | grep -qi "Application Not Responding" && fail "..." || note "no ANR"
    else
      not_measured "the window list could not be read (${READ_ERR}), so whether an ANR was on screen is NOT MEASURED"
    fi

`read_out` keeps the probe's output and its exit status; `not_measured` prints the row and counts an
instrument fault. Both live beside the gate that uses them, so copy the pair rather than inventing a
third spelling.

## 2. Three endings, in this order

1. **any failed row** -> `GATE: FAIL`, exit 1
2. else **any instrument fault** -> `COULD-NOT-RUN`, exit 3
3. else -> `GATE: PASS`, exit 0

The order is the point. A row that actually failed outranks a row that could not be read, or a real
defect hides behind an unrelated dead probe - the same lie this rule removes, one level up. When both
happen the run is red and says both facts: the `RESULT:` line carries `checks_failed=N` and
`read_faults=N` side by side, and a `NOT MEASURED:` line says the faults are counted in neither
direction and the failures stand on their own.

The exit code carries the verdict and nothing else. A consumer that needs finer detail - was it red, or
was it blind - reads the numbers off the `RESULT:` line rather than the exit status.

Exit 3 is the only could-not-measure code. Exit 2 is not one, anywhere in this tree, and must not be
introduced for it: a caller cannot tell a 2 with a new meaning from a 2 it already reads as something
else. Where a gate or its consumer still uses 2 for that fact, converge on 3 in one commit with the
consumer rather than teaching the reader to accept both.

## 3. A step's lines are separate processes

A reactivecircus script: block runs one sh -c per line, so a variable set on one line is gone on the
next and a multi-line construct is rejected outright - 'sh: 1: Syntax error: fi unexpected' - carry
state in files, keep every check on one line, and run tools/ci/lint-empty-verdict.py --rule
script-lines after editing.

This applies to the `script:` blocks in `.github/workflows/`, not to the `.sh` files those blocks call:
inside a script, a multi-line `if`/`fi` is fine.

## 4. Every dump is bounded, and says so

`uiautomator dump` waits for the window to go idle before it writes. A screen that updates itself - a
monitor tab rewriting its readings every second, a clock, a live counter - never goes idle, so the dump
blocks far longer than it should, sometimes indefinitely. A gate that hangs is worse than one that lies,
because nobody reads a page that never finished.

Put the dump under a hard timeout, prefer `uiautomator dump --compressed`, and say on the row that the
dump was taken under a timeout so a truncated tree is not mistaken for a small screen. A dump that times
out is a missing dump: NOT MEASURED with the timeout named, never a failed row and never an empty tree
read as an empty screen.

## 5. No exemptions

An allowlist, a skip or an exemption is the wrong answer by default. A rule that flags a correct gate is
fixed by fixing the rule or the gate, not by teaching the rule to ignore it.
