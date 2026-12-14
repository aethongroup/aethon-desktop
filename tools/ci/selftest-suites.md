# The self-test runner, designed and not yet built

Measured 2026-12-13: **172 scripts under `tools/` expose `--self-test`, and 77 of them are never called with it from
any workflow.** The fixture-coverage lint counts cases; nothing runs them. Two different facts, and only one of them
was true.

The FERRY lane found the corner of it: three publisher scripts (`nur-publish-install.sh`,
`redline-publish-install.sh`, `ferry-publish-install.sh`), no callers between them. It wired its own
(`ferry-android-release.yml:213`). Wiring the other 76 one at a time is work nobody will do, which is why this is a
runner and not a lint.

## Why not a lint

A gate that fails whenever a `--self-test` has no caller would be red on 77 the day it lands. A permanently red alarm
is one nobody reads, and this lane spent the night learning that three times. So the 77 are declared debt with a
count, and a fix has to move the number.

## The three buckets

Every script exposing `--self-test` is in exactly one:

1. **runs** - the runner executes it and reads its exit code.
2. **declared skip, with a reason** - emulator, adb, a device, the network, credentials. A skip without a reason is
   the thing this record exists to prevent.
3. **not yet read** - in neither of the above. The count is carried and printed, never silent. Without this bucket a
   subset start makes the other sixty invisible, and an invisible majority is how 77 became 77.

## The four controls

- green at the declared count
- red on a script that is in none of the three buckets
- red when the record overstates - a declared suite that no longer exists
- red when the unread count shrinks without the record moving, so reading one has to move the number

## The summary line

On every run: found, ran, passed, failed, could-not-run with the reason for each, not-yet-read. A gate that ran zero
suites and exits green is the lie; a gate that ran 20 of 172 and does not say so is the same lie with a bigger number.

Exit: 1 for a failure not in the debt record, or a set that disagrees with the record; 3 for a could-not-run that is
not declared; 0 when the sets match.

## Where it runs, and what to start with

The daily path, not the hourly full run: the full run keeps its two minutes, and a suite that hangs costs the day
rather than the hour. Measure the wall clock on the first run and promote it later only if it is small - some of the
172 build and download things.

Start with the subset under `tools/release` that takes no arguments and reads no network. Do not read all 77 first:
that is a reading task that produces no execution, and execution is the point.
