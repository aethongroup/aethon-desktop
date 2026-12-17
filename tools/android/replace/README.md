# Coming back after an update, measured

Android kills the app when its own package is replaced. `ACTION_MY_PACKAGE_REPLACED` is the one thing the
system still delivers to the new build, and what a build may do with it is the question this directory
answers on a real guest rather than by reasoning about it.

## The instruments

`build-probe-apk.sh` builds a tiny signed app four times - same package, same key, same activity, same
receiver class, one constant apart - so a run can compare four behaviours and nothing else:

| mode | what the receiver does |
| --- | --- |
| `start` | opens the app directly (what nine of the products do today) |
| `notify` | posts a notice whose tap opens the app, and starts nothing |
| `fsi` | asks the system for a full-screen launch from that notice, and starts nothing |
| `none` | writes the broadcast down and does nothing (what Al-Hayat does today) |

`mechanism-probe.sh` measures one of them per run: install, open, replace the package, then read the resumed
activity, the shade and the system's own sentence, with nothing touching the guest. One line per run.

`reopen-check.sh` is the same reading for a real product: give it a package and two published builds, and it
prints one line - `reopened`, `notified`, or `did-not-come-back` with the system's reason - and then measures
the one route a person actually has, their own icon.

`apk-facts.py` reads the artifact, not the tree: does this build declare a receiver for the broadcast, does it
carry installer code, may it post a notice. A build with no receiver cannot come back however its code is
written, and that is a fact about the bytes people install.

## What a line looks like

    REOPEN LUCID com.aethon.lucid 1.10.49->1.10.54: did-not-come-back - nothing brought it back (no after 45s); nothing from the package was in the shade (0); the system refused the receiver's start: Abort background activity starts from 10234 | shade: 0 | person's route: the icon tap tapped at 540,1573 opened it: yes after 4s | expected reopened -> FAIL

The verdict word is the first thing on the line, and the expectation and the grade are the last, so a green
cannot be read as "it reopened" when it did not.

## Running it

    tools/android/replace/build-probe-apk.sh --mode notify --version-code 1 --version-name 1.0 \
      --target-sdk 33 --out old.apk
    tools/android/replace/build-probe-apk.sh --mode notify --version-code 2 --version-name 1.1 \
      --target-sdk 33 --out new.apk
    tools/android/replace/mechanism-probe.sh        # MODE, GRANT, API_LEVEL, OLDER_APK, NEWER_APK, PKG

    tools/android/replace/reopen-check.sh --package com.aethon.lucid --older old.apk --newer new.apk \
      --expect reopened --label LUCID

On a runner, through the shared emulator action:

    package-replace-mechanism-probe.yml   the four behaviours, on API 33 and 35, notice granted and refused
    package-replace-reopen.yml            the reusable per-product check (workflow_call and dispatch)
    reopen-fleet.yml                      the same check on every Android product, one row each

Nothing in here publishes: the probe APKs are signed with a throwaway key on the runner and thrown away, and
a product check only ever installs the published, release-signed builds, each held to the sha256 its release
publishes.

## exit codes

`0` the build did what the run expected, `1` it did not (the line says which part), `3` could not measure -
the line names the instrument that failed, and that is never a verdict on the product, `78` not run - the
guest would not bring the app to the front, so the state a person updates from was never reached and nothing
about the product was measured. 78 exists so a run list can tell "the machine would not run it" from "we
looked and the answer is wrong": the answer to a 78 is another run, not a repair.

### 78, and how it was proved

78 is the launch fault: the guest never brought the app to the front, so the state a person updates from was
never reached and nothing about the build was looked at. It is not 3 (the instrument tried and was blind) and
not 1 (the build was measured and is wrong); a build that crashes on launch fails as 1, because the branch
looks for its crash in the log before it will call the fault the machine's.

Proved on 2026-12-15 by making the fault happen: the STASH pair that passes at `launch_seconds=150` was run
again at `launch_seconds=1` (run 49587891246), so the guest could not have brought the app forward. The gate
exited 78, `tools/release/gate-exit.sh` printed

    NOT RUN (exit 78): the reopen check, STASH never got as far as measuring the product, so this step is not
    a verdict and not a pass.
      the gate's own line: NOT RUN: REOPEN STASH com.aethon.stash 1.1.1 - the app never came to the front
      before the replacement (no after 1s), so the state a person updates from was never reached and nothing
      about the product was measured (the guest, not the app: run it again)

and the run is GREEN with a warning annotation titled "NOT RUN - the reopen check". A row is never written
from such a run: it measured nothing, and the product keeps the verdict its last real check gave it.

### The rule for writing a row

A verdict line goes into a row only if `tools/android/replace/verdict-evidence.sh <verdict.txt> [<run log>]`
prints it. It refuses a NOT RUN line, a missing or empty file, anything that does not start with REOPEN, and
any run whose log carries an INJECTED FAULT line - the fault this gate can be told to make on purpose with
`GATE_INJECT_LAUNCH_FAULT=1` (the workflow input `inject_launch_fault`) so the NOT RUN path can be proved. The
row is the record of what was measured, and the one thing it must never contain is something that was not.

The same defect has a second home, and it was found the same night. The LUCID device gate's summary step had a
comment saying it existed so that "a gate that could not measure reads as 3 with its own sentence rather than
as an ordinary red", and code that handed the translator the summariser's return code instead of the gate's -
so every outcome arrived as a pass, and one run carried "NOT RUN (exit 78)" and "gate: the LUCID device gate
passed" two lines apart. The comment described the intent, the code did something else, and nothing compared
the two, which is exactly the shape of a row claiming a verdict a run never gave. `tools/ci/lint-gate-exit-code.py`
now asks that question of every gate-exit.sh call in every workflow, and runs in the hygiene checks.
