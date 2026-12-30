# self-tests that cannot fail

A self-test that prints `FAIL` and exits 0 is worse than no self-test: it reports green forever. This
directory holds the sweep that finds them, behaviourally, by planting faults and watching the exit code.

Measured 2026-12-30 on `ensure-release` (LUCID): its self-test printed `SELF-TEST FAIL reftarget` and then
`SELF-TEST PASS`, exit 0, because the verdict sat inside one `case`'s `else` branch.

## Run it

```bash
tools/ci/selftest-cannot-fail/sweep.sh tools/release/guard-published.sh tools/release/ask-router-deploy.sh
```

Per file: run its `--self-test` (baseline). If it does not pass, report `BASELINE-NOT-ZERO` and stop — a
file whose self-test is red in a clean checkout cannot be planted on, and is its own finding. If it passes,
plant faults in the SUBJECT and re-run:

| mutant | what it breaks |
| --- | --- |
| `return 0` -> `return 1` | the subject's success path answers failure |
| `-eq 0` -> `-eq 1` | a numeric verdict inverts |
| `-ne 0` -> `-ne 1` | the other numeric verdict inverts |
| `= 0 ]` -> `= 1 ]` | a string equality verdict inverts |
| `exit 0` -> `exit 1` | a success exit becomes a failure |
| `return 1` -> `return 0` | a refusal answers success |
| `exit 3` -> `exit 0` | could-not-run answers success |

`CANNOT-FAIL` means every mutant that landed was missed: the fault is in the code the self-test judges, and
the self-test did not notice. `NO-MUTANT` means no pattern matched the subject — that is not a pass, it
means this file needs a mutant written against its own code.

## Two things learned the hard way

**Never mutate the harness.** The first `return 0` in `feed-dirty.sh` belongs to the self-test's own `gh`
stub, and mutating it proves nothing: the stub only answers differently when a case asks it to. `mutate.py`
excludes the `self_test()` function body for exactly this reason.

**`out=$(...); rc=$?` never reaches `rc=` under `set -e`.** A self-test case written that way ends the file
at that line when the command fails, which reads exactly like a file with fewer checks. Write it
`if out=$(...); then rc=0; else rc=$?; fi`. This cost a cycle on `guard-published.sh` and will cost one per
file until it is a habit.


## The second shape: the function is tested, the carrier is not

Distinct from the unreachable branch, and probably commoner. A self-test whose cases call an internal function
and check its return code proves the function refuses. It does not prove the script exits non-zero when it
refuses - and the function that carries the verdict out can be broken while every case still passes.

Worked example, `tools/release/emulator-provenance-gate.sh`, 2026-12-30 - and the first attempt at it was
wrong in a way worth recording. The file defines `fail() { echo "FAIL: $*"; exit 1; }` at line 28, and mutating
that changes nothing: `fail` is never called anywhere in the file. A helper that is never called is not a
carrier, and mutating it reads as a finding when it is dead code.

The carrier is the line that turns a verdict into an exit code. Here it is line 157:

```bash
judge_log "$LOG" "${LABEL:-$LOG}"; exit $?
```

Change that `exit $?` to `exit 0` and the self-test stays green while the script prints `FAIL: ...` and exits 0.
The fix adds two cases that run the SCRIPT through its own `--log` argument - one on a log with no pass line
expecting exit 1, one on the reference log expecting exit 0 - and the same mutation then goes red.

So: find the line that exits with the function's return, and mutate that. Not the helper's own `exit`.

`carrier-scan.py` finds the candidates: does the self-test block ever execute the script itself (`"$0"`,
`bash "$0"`, `"$SCRIPT"`)? If it never does, the carrier is untested. That is a candidate and not a finding -
`eon-two-press-drive.sh` is carrier-untested and still catches the `fail()` mutation, because its cases call the
function inside a subshell where `exit 1` becomes the case's exit code. Prove it by planting; do not report the
scan's verdict.

The fix shape is the same as everywhere else: add one case that runs the script itself against a planted bad
input and asserts the exit code.

## A third trap: an apostrophe inside `${VAR:+...}`

Reported by another lane from `build/install-test.sh`, and verified here:

```bash
V=1
echo "${V:+the card's number is set}"
echo after
```

`bash -n` answers `unexpected EOF while looking for matching '` at the expansion and then `syntax error:
unexpected end of file` at the end of the file. The whole file stops parsing, and the message points at the
expansion rather than at the prose - it reads like a structural fault somewhere else, which is how it survives
a review. Keep quoted prose out of `${...:+...}`: use an `if`, or put the sentence in a variable first.

It belongs beside the `set -e` note for the same reason: a file that will not parse and a file whose self-test
cannot fail both read as "this guard is fine" when nobody runs it.

## The shape outside the guard: an invocation that cannot see the exit code

A guard that answers correctly and an invocation that discards the answer look identical in a green run, and
this is the only shape of the four that lives outside the guard's own file - which is why nobody swept for it.

`invocation-scan.py` reads every workflow and tool file for the guards by name and reports four shapes:
`PIPE` (`| tee/head/tail/grep` with no `${PIPESTATUS[0]}` read), `OR-TRUE`, `DROPPED` (`X=$(...)` with no `$?`
on the line or the next four), and `BACKGROUND`.

**It took three rules to make its zero mean something, and each one was a false positive first:**

1. **command position** - the guard's path must start a command (start of line, or after `;` `|` `&&` `||`
   `$(` `then` `do`), not appear anywhere in the line;
2. **a quoted name is text** - `grep -q 'gate-exit.sh'` and an echo sentence are not calls;
3. **run, not mentioned** - an interpreter must be named (`bash`/`sh`/`node`/`python3`), so
   `wc -c < /tmp/guard/publish-release-asset.sh` does not count, and neither does a `gh api .../contents/...`
   size read that names the file in its URL.

**What its zero covers:** eight guard names across `.github/workflows`, `tools/release` and `tools/ci` of
aethon-desktop - guard-published, assert-live-version, deploy-readback, ask-router-deploy,
emulator-provenance-gate, cleanup-created-release, deploy-version-has-release, gate-exit, provenance-step and
publish-release-asset. Measured 2026-12-30: zero hits.

**What it does not cover:** node and python gates, and an invocation built from a variable (`$GATE ...`), which
no static rule can resolve. Read the zero as "no shell invocation of these ten discards the exit code", not as
"the fleet is clean".

**Prove it still catches:** plant `bash tools/release/gate-exit.sh ... | tee /tmp/o.txt` in a file and it answers
`PIPE`; plant the same call with `|| true` and it answers `OR-TRUE`; a clean call answers nothing.

## What correct looks like

A sweep that only reports defects teaches nobody what to copy. Three invocations checked by hand on
2026-12-30, all correct, all the same discipline - capture the code, map every documented ending, and make the
`*` case refuse rather than pass:

```bash
# a pipe for the log, the code from the pipe, not from tee
bash tools/release/deploy-readback.sh ... 2>&1 | tee /tmp/readback.txt
RB=${PIPESTATUS[0]}
bash tools/release/gate-exit.sh "the read-back" "$RB" /tmp/readback.txt

# a command substitution under set +e, the code on the next line, every ending mapped
set +e
ASK_OUT=$(bash tools/release/ask-router-deploy.sh 2>&1)
ASK_RC=$?
set -e
case "$ASK_RC" in
  0) ;;
  3) echo "COULD-NOT-MEASURE: ..."; exit 3 ;;
  *) echo "FAIL: ..."; exit 1 ;;
esac
```

The `*)` arm is the part that matters: a guard that grows a new ending must not fall into a pass.

## What a fix looks like

Do not weaken the assertion — add the case that reaches the branch. The two fixes from 2026-12-30:

- `ask-router-deploy.sh`: the stub always answered a clean empty run list, so the run-list verdict was never
  read. The fix teaches the stub four answers (0, 2, not-a-number, HTTP 500) and asserts both directions:
  a clean read must not claim it could not read, and an unreadable one must still ask and say so.
- `guard-published.sh`: every verdict function was tested one at a time, but nothing ran the script against a
  host that stays missing, so the `exit 1` carrying the verdict was unread. The fix runs it against a local
  server that answers 404 to everything and asserts the exit code is 1.

Each was proved by planting the fault afterwards and watching the file go red.
