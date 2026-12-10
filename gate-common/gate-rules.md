# The gate rules

One list, one place. Every rule below was paid for by a run that printed a verdict it had not earned,
or by a ship that went out on a proof that was not there.

**Why this file exists.** Until 2026-12-10 each lane kept its own rules in its own README: Al-Mahdi's
gate, LUCID's `tools/release/gate/README.md`, the ORION gate, the Nur gate and STASH each restated
some of them and none restated all. Five copies meant a rule that fired in one lane did not fire in
the next, so the same defect was found five times or not at all. On that day it was found in three
trees within an hour, and two rows were still open at the end of it - Al-Mahdi's `absent-input` at
`almahdy-android-src/gate/run.sh:609` and Nur's `defaulted-inputs` at `nur-android-gate/shoot-all.sh:11`
- both the same shape, both sitting in lanes that did not share a list (hygiene run 48538749907).

A lane README keeps what is specific to its lane: its device, its product, its own numbers. Anything
that is true of every gate belongs here, and is written here once, in the strongest form it was
learned in. When a rule moves, it does not get softer.

---

## 1. Plant the fault, watch the row go red, then plant a good input and watch it pass

A check proved in one direction is not proved. A row that has only ever been asked to pass cannot be
told from a row that always passes.

**Earned by:** the ORION landscape gate's chevron control (run 48527750101, 2026-12-10). The control
hides `#gmore` on a grid the probe has already measured as scrollable, and requires the judge to go
red: `PASS: the fit judge goes red on a chevron that is really hidden, on a grid the probe measured as
scrollable at 1280x740`. The same control had earlier called a correct judge broken because it ran at a
size where the grid does not scroll - a planted control has to plant its premise too.

The same day, in `tools/release/derive-downloads.mjs`: the field guard was proved by running it against
the live feed and watching it exit 1 naming 126 dropped fields (`forge/windows.checkedAt`, ...), then
exit 0 with the explicit flag. A guard only ever asked to pass is not a guard.

## 2. Every could-not-measure branch gets its own planted input, and exit 3 means could-not-measure

Not 0, not 2. Exit 2 is not a could-not-measure code anywhere in these trees, and must not be
introduced for it: a caller cannot tell a 2 with a new meaning from a 2 it already reads as something
else. Converge on 3 in one commit with the consumer.

**Earned by:** PRISM's visual check (before 2026-12-10), which timed a SurfaceFlinger layer that never
presented a frame, so every timestamp came back none, the comparison had nothing to compare, and the
verdict walked through as a pass; the same gate's pixel check never ran because Pillow was missing on
the runner, and that was reported as a pass too. Two passes on nothing.

## 3. Print the decision, not a sentence about it

A row that is true and tells nobody what to do is not finished. The values the verdict was made from
go in the log: the handles, the numbers, the line the probe printed.

**Earned by:** the ORION front row before it was fixed (run 48527750101, 2026-12-10), which printed
`FAIL: the ORION activity is not in front` and nothing else - no window, no focused handle, no logcat -
so a whole day was spent working out what it had seen. It now prints the focused window and the last
ORION lines.

## 4. A missing input never becomes a plausible value

Measured, or could-not-measure naming what is missing. A default is a value somebody chose, and a row
that reports it as a measurement is reporting a fact it never read.

**Earned by:** Al-Mahdi's gate, 2026-12-10 (hygiene run 48538749907): `run.sh:609: SITE is guarded, runs
exit 1 only when SITE is set, and nothing says the check did not run when it is not` - an unset input was
a silent skip. The same day, Nur: `nur-android-gate/shoot-all.sh:11: MODE defaulted to 'discover', then
feeds a comparison, a target (host, path or device)`. Both rows are the same shape.

## 5. A capture that overwrites another capture cannot prove a change

Name a capture for what it holds, not when it was taken. Two rows that write the same file are one
row's evidence and the other's silence.

**Earned by:** the LUCID and Al-Mahdi gate trees, 2026-12-10, where a capture loop rewriting its own
output could not tell a screen that changed from a screen that was photographed twice.

## 6. An instrument that could not see the thing it judged voids the row

A starved machine, a strip cadence the probe cannot resolve, an ANR window over the dialog, a chooser
that picks "Close", a tap at 0,0: the row says COULD-NOT-RUN naming the instrument, never a verdict on
the app.

**Earned by:** STASH gate run 48535897664 (2026-12-10): `uiautomator refused the dump ... [ERROR: could
not get idle state.]` on every attempt, so the sheet's final state was never read - and the row that
read it said NOT MEASURED rather than failing the app. Also the ORION camera row (run 48451692378,
2026-12-10), where a permission dialog could not be tapped because an ANR window sat on top of it.

## 7. A judgement that was made must not be swallowed by an unrelated refusal on the same row

When two facts land on one row, the one that was actually observed is reported first, and the refusal
is reported beside it rather than replacing it.

**Earned by:** the ORION ANR split (02b877c9, 2026-12-10). The camera row went COULD-NOT-RUN because a
tap could not reach the dialog, but the ANR was a product fact and was given its own row and trace
rather than being absorbed into "the harness could not run". A failed row outranks a could-not-run row,
so the run exits 1 on the ANR instead of 3 reading as "nothing was measured".

## 8. A network failure is exit 3 with the reason, never a red about the product

A 403, a timeout, a rate limit is a fact about the run, not about the build. Say which request failed
and what it answered.

**Earned by:** the store lane, 2026-12-10 09:51:55, hitting anonymous GitHub quota (403 on page 7) while
the publishing lanes wrote with a credential; and the ORION pin row before 2de2bae5, which failed a
correct build on a check it could not complete.

## 9. A could-not-measure that repeats on every run since the row was written is a fault in the instrument until proven otherwise

The repetition is the evidence. Read the instrument before the verdict becomes a fact about the app.

**Earned by:** ORION's landscape row, twelve runs on 2026-12-10, ten failures and two cancellations, all
stopping at the same emulator row - which turned out to be the harness racing its own restart, not the
layout. And a 2016 `p7zip` failing on NSIS 3's embedded uninstaller, which looked exactly like a corrupt
installer and which three lanes believed.

## 10. Push, do not update a ref

Rebase on a non-fast-forward rejection, never force. Record main's sha before and after every push.

**Earned by:** the shared-tree work of 2026-12-09/10, where several lanes write the same repository at
the same time and a forced update would take another lane's commit with it.

## 11. Read the head and the blob before a write, refuse when the head is not what the commit was built on, and stop on a conflicted stash pop whatever the time is

A write built on a head that has moved is a write to a file nobody has read.

**Earned by:** the release and gate lanes of 2026-12-09/10, where a patch built against one head was
applied to another and the conflict had to be read rather than resolved by taking a side.

## 12. A one-shot wake whose trigger is unmet is dropped, not deferred

A wake waiting on an outside condition is a cadence on that condition. A one-shot with an unmet trigger
never fires, and that is the contract, not a failure.

**Earned by:** the DATUM lane's wakes of 2026-12-10, where a one-shot created for a single check kept
being read as a promise that the check would happen.

## 13. A row named for a path it did not take is a row named for a thing it does not check

Rename it, or add the case that earns the name. The name is a claim.

**Earned by:** the ORION gate's `drawing_diagnostic` (0793f5b2, 2026-12-10), which narrated a cause it had
not observed - it tapped focus away and then said the tap had stopped the drawing, over six samples
already reading delta=0. And the fit judge's wide-viewport rows, which were named for the dock's fit and
were being read as the phone layout.

## 14. A notice behind authentication is not evidence

The decisive values go in the notice itself. A link to a page only some reader can open is not a proof
that anything happened.

**Earned by:** the release lanes of 2026-12-10, where a run's outcome was reported as a URL to a private
run page rather than as the numbers the run produced.

---

## How this file is kept

- A new rule lands here first, with its incident and the date, in the strongest form it was learned in.
- A lane README points here and keeps only what is specific to that lane.
- The hygiene workflow reads this file and reports which lane READMEs still restate a rule of their own,
  so a copy that drifts is visible instead of silent.
