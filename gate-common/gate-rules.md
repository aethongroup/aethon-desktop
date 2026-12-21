# The gate rules

One list, one place. Every rule below was paid for by a run that printed a verdict it had not earned,
or by a ship that went out on a proof that was not there.

## A read that follows a write may be reading a stale view

Paid for on 2026-12-14. The desktop finalize step created a tag through the API (exit 0) and read it back
once; the read found nothing, so the step reported "not on the remote after creating the ref by api" and
died - for a tag that existed. Worse than a wrong line: the run left the tag behind, and the next run built
a newer commit and then refused to move a tag that named another tree, so one stale read blocked three
products' cuts.

The rule: a verify that follows a write retries before it reports failure, and a failure report says how
many attempts it made. This is the mirror image of a missing measurement reported as an answer - there the
read produced nothing and we called it a fact, here the write happened and we called it a failure. Both are
a verdict the run did not earn.

And the corollary: when a step creates something and then fails, it removes what it created, and it names
what it removed and why in the run's own output. A silent cleanup is a thing that vanishes with no
explanation six weeks later.

## A gate that has never been green is not evidence of a clean product

Paid for on 2026-12-14. CORTEX's device gate failed on 2026-12-08 twice, both times before it measured
anything: "the page never painted a stable, readable tree in 60 s" and "the lock screen was still up after
five unlocks". Those runs were read as red gates rather than as gates that never ran, and nobody looked at
the product for six days. When the gate was finally able to run, it produced the first true statements
anyone had about that app - four real defects - on the first try.

The rule: a gate whose history is all failures and no measurements is reported as NEVER MEASURED, not as a
failing product and not as a passing one. The count of runs says nothing; the count of measured rows does.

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

**The merge, later on 2026-12-10.** Creating the file was not enough: three lanes pointed at it and two
kept their own numbered rule sets beside the pointer - `tools/release/gate/README.md` with seventeen rules
and `almahdy-android-src/gate/README.md` with fourteen. Between them they held the founding rule of the
whole sweep ("a check may not use a failed read as a verdict", now rule 15) and twelve others that the
shared list had never carried, so the file was short as well as duplicated. Those rules were merged here in
the strongest form either copy had, and both READMEs now keep only what their lane measures. The list went
from 14 rules to 39.

## What is in it

1.   Plant the fault, watch the row go red, then plant a good input and watch it pass
2.   Every could-not-measure branch gets its own planted input, and exit 3 means could-not-measure
3.   Print the decision, not a sentence about it
4.   A missing input never becomes a plausible value
5.   A capture that overwrites another capture cannot prove a change
6.   An instrument that could not see the thing it judged voids the row
7.   A judgement that was made must not be swallowed by an unrelated refusal on the same row
8.   A network failure is exit 3 with the reason, never a red about the product
9.   A could-not-measure that repeats on every run since the row was written is a fault in the instrument until proven otherwise
10.  Push, do not update a ref
11.  Read the head and the blob before a write, refuse when the head is not what the commit was built on, and stop on a conflicted stash pop whatever the time is
12.  A wake that waits on something outside is a cadence, never a one-shot
13.  A row named for a path it did not take is a row named for a thing it does not check
14.  A notice behind authentication is not evidence
15.  A check may not use a failed read as a verdict
16.  Three endings, in this order: a red, then a blind run, then green
17.  A workflow block's lines are separate processes
18.  A pipeline's status is its last command's, so the guard decides the row
19.  A check whose answer depends on when you ask is not a gate
20.  Nothing a user can download becomes visible until every check on it has passed
21.  A tag names the bytes, or the run fails
22.  The version on the tin is a claim about the bytes inside
23.  A probe is bounded, and the row says it was bounded
24.  A path one step writes and another reads is a contract
25.  An assertion names the read that establishes its premise
26.  Match the row's value, not the label
27.  A note goes inside the branch that passed
28.  A row names its inputs before it judges, and a row without them is refused
29.  A count names its surface
30.  A state that is still changing has no verdict yet
31.  A guard that looks for a derived value inside the tree that derives it can never pass
32.  A comment between env assignments and the command ends the continuation
33.  No exemptions
34.  A gate that exists only inside a workflow is not a gate we have
35.  A gate that runs only after the push teaches the fleet instead of the lane
36.  A rule about one file is not a rule, it is a fix
37.  A release is cut from a committed tree, and a build id prints beside its commit
38.  A log grep that matches the echoed script body proves nothing
39.  A published artifact is confirmed at the door, and a cached door is warmed before it is read
40.  A built-in label carries a key, and the test for it is mechanical
41.  A gate that overstates is not the safe gate

Numbers are stable: the trees cite rules by number in their own comments, so a rule keeps its
number when the list grows and a rule that is superseded says so in place rather than renumbering
its neighbours.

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

And the exit has to be reachable: under `set -e`, `out=$(cmd)` ends the script the moment `cmd` exits 3,
before `$?` is read, so a check written that way dies in exactly the case it exists for. Capture with
`out=$(cmd) || rc=$?` and branch on `rc`.

**Earned by:** the ORION subject rule (960243012, 2026-12-12), whose own wiring read a 3 through
`out=$(cmd)` and would have lost the verdict in the one case that produces it. Also PRISM's visual check (before 2026-12-10), which timed a SurfaceFlinger layer that never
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
feeds a comparison, a target (host, path or device)`. Both rows are the same shape. A third face the same day, in a
release step: a check that used `$NAME` and `$SHA`, which are set in the payload step and do not exist in
the next one - a step is its own shell - so as written it would have curled an empty base and failed every
run, naming nothing.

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

## 12. A wake that waits on something outside is a cadence, never a one-shot

A wake waiting on an outside condition is a cadence on that condition. A one-shot with an unmet trigger
never fires, and that is the contract, not a failure; a one-shot is for a clock time that matters in
itself, and for that use it takes no trigger.

**Earned by:** the Al-Mahdi gate, 2026-12-10: the wake that was to read a CI run and then deploy was a
one-shot at 05:58 with the trigger "the run has finished", the run was still going, so the wake was dropped
and the deploy would have waited on a wake that had already gone. And the DATUM lane the same day, where a
one-shot created for a single check kept being read as a promise that the check would happen.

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

## 15. A check may not use a failed read as a verdict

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

**Earned by:** the whole of 2026-12-10, which is the day this rule was found four times in four lanes. The
Al-Mahdi gate gave it two more faces on a real device: a strip clock read through a shell that ate its
quoting came back empty and every frame offset was then measured from zero, so fourteen launches read as
53 to 281 seconds late; and the same run's poll loop counted fourteen refused strips as fourteen launches
in which the mark did not paint, and went red on a fine build. Zero is a value; empty is not.

## 16. Three endings, in this order: a red, then a blind run, then green

1. any failed row -> `FAIL`, exit 1
2. else any instrument fault -> `COULD-NOT-RUN`, exit 3
3. else -> `PASS`, exit 0

The order is the point. A row that failed outranks a row that could not be read, or a real defect hides
behind an unrelated dead probe. When both happen the run is red and says both: the `RESULT:` line carries
`checks_failed=N` and `read_faults=N` side by side, and a `NOT MEASURED:` line says the faults counted in
neither direction and the failures stand on their own. The exit code carries the verdict and nothing else;
a consumer that needs to know which kind of bad it was reads the numbers off the `RESULT:` line.

**Earned by:** the ORION ANR split (02b877c9, 2026-12-10), where the camera row could not be run and the
ANR it saw was still a product fact that needed its own row - see rule 7. And the release gates of the
same day, whose reds and blindnesses had been arriving as one status code.

## 17. A workflow block's lines are separate processes

A `reactivecircus`-style `script:` block runs one `sh -c` per line: a variable set on one line is gone on
the next, and a multi-line construct is rejected outright (`sh: 1: Syntax error: fi unexpected`). Carry
state in files, keep every check on one line, and run `python3 tools/ci/lint-empty-verdict.py --rule
script-lines` after editing. This is about the blocks in `.github/workflows/`, not the `.sh` files they
call: inside a script a multi-line `if`/`fi` is fine.

A block that opens with `set -e` is the same mistake wearing protection: the line sets it, its own process
exits, and the lines after it run unprotected. `tools/ci/inert-set-e-baseline.json` holds the blocks that
still stand that way, per file. Converting one lowers its entry in the same commit; a baseline that shrinks
without a word fails as loudly as a new block, and a block that is gone because what it guarded went away
gets a `retired` entry saying where that went.

**Earned by:** `lucid-v50-runtime`, 2026-12-10. With a stub adb that fails the install, the script built
out of the block exits 1 after a single adb call; the block itself, run the way the runner runs it, made
all eleven of its adb calls - cleared logcat, launched with monkey, took two screenshots, pulled a
uiautomator dump - and finished by printing "no fatal exception". A gate that never installed the app does
not produce a weak result; it produces a confident false one. Also `set -o pipefail` written as its own
line: the runner's dash answers `sh: 1: set: Illegal option -o pipefail` and that error's status is
discarded like every other line's.

## 18. A pipeline's status is its last command's, so the guard decides the row

`| tee`, `| head` and `| wc -l` hand back the last stage's status, so a row named for a check can pass on
`tee`'s exit code while the command that mattered failed. The pattern to look for is not the pipe, it is
the guard: does anything in the row read the status of the thing being checked? `echo "$V" | grep -q X`
is fine, because there grep's status is the answer. `make | tee log` is not, because tee's status is.

**Earned by:** the update step of 2026-12-10, where `grep '^Success' update.txt` read a file that already
held the previous build's `Success` line and the install line's status was taken by `| tee`, so a failed
update matched the old build's own row and the step went green.

## 19. A check whose answer depends on when you ask is not a gate

If the thing being compared moves under the check - a site that redeploys, a cache that expires, a
registry that lags - then the check's verdict is a fact about the moment it ran. Point the check at
something immutable (the artifact, its manifest, its hash) and print the moving surface as a note. A
timing-dependent comparison may still exist, but it cannot be the thing that decides whether a build ships.

**Earned by:** the PRISM Arabic page parity rows, 2026-12-10. The step required the APK's `index.html` to
hash equal to whatever `prism-axd.pages.dev` served at that instant; the site redeployed at least three
times between 12:42Z and 13:29Z, twice with the same version string, so the requirement could not hold and
1.0.119 was "behind the live page" before it finished publishing. It was replaced twice - `a6fc4a2d` for
the payload row and `7398e8cf` for the read-back row - by comparing the artifact against the payload
release asset the manifest already pins and against the tree the build assembled, with the site's answer
printed as a note.

## 20. Nothing a user can download becomes visible until every check on it has passed

A check that runs after the artifact is public is a comment with an exit code. The order is: create the
release as a draft, build and check, promote on green, prove the promoted artifact public by downloading
it and matching the hash the release carries beside it, and only then let the door be read. On red, leave
it a draft and put the reason on it.

**Earned by:** PRISM Android, 2026-12-10 (`b9166339`). Three releases were downloadable from red runs:
1.0.117 and 1.0.119 failed close-the-door after the APK was public, and 1.0.118's provenance read-back
failed while the file it was reading stayed published. The ordering changed rather than the wording of the
checks, and the door step, which waits out a 60-second redirect cache, became the thing that can pull a
shipped build back to a draft instead of the thing that decides whether it ships (rule 19).

## 21. A tag names the bytes, or the run fails

A release tag is a claim about which commit produced the artifact. A re-run reuses the tag that already
exists, so without a re-point the tag keeps naming an earlier attempt's commit while the assets are
replaced. Point the tag at the commit the run built while the release is still a draft, read it back
before anything is uploaded, and fail rather than publish under a name that lies. A release that is
already public is never re-pointed - a public tag may be pinned somewhere - so that run fails with "cut a
new tag for this build" instead. A draft carries no tag ref until it is published, so create the ref when
it is absent and re-point it when it is present.

**Earned by:** PRISM Android, 2026-12-10 (`3df59224`, `0e0bf603`). `prism-android-v1.0.118`'s tag named
`9c84a2be` and `v1.0.117`'s named `96a47b94`, and no run that day built either commit: the APK inside them
was real and the name on it pointed somewhere else. The first release after the fix, `prism-android-v1.0.120`,
has a tag naming `a62fbb42`, the commit that run built.

## 22. The version on the tin is a claim about the bytes inside

A version typed as a dispatch input moves whether or not anything landed. Before a release is cut, the
version inside the payload is compared with the version this run stamps, and with the previous published
release read out of its own APK rather than taken from the tag. A run that would publish a payload
identical to the last release must declare itself a repackage, and a repackage keeps the previous version:
the number does not move for a re-cut. A repackage declared over a payload that did change is refused too -
a new payload is a release, not a repackage.

**Earned by:** PRISM Android, 2026-12-10 (`a9210f47`): 1.0.118 to 1.0.119 were byte-identical payloads
differing only in `build-identity.json`'s own version name and run id, and `prism-payload-v157`'s manifest
states 1.0.118 while the 1.0.119 APK was stamped 1.0.119 over it - the version on the tin disagreed with
the version inside the payload at the exact point a user checks before updating.

## 23. A probe is bounded, and the row says it was bounded

`uiautomator dump` waits for the window to go idle before it writes, so a screen that updates itself - a
monitor tab, a clock, a live counter - never goes idle and the dump blocks, sometimes indefinitely. A gate
that hangs is worse than one that lies, because nobody reads a page that never finished. Put the dump
under a hard timeout, prefer `uiautomator dump --compressed`, and say on the row that a timeout was in
force so a truncated tree is not read as a small screen. A dump that times out is a missing dump: NOT
MEASURED with the timeout named, never a failed row and never an empty tree read as an empty screen.

**Earned by:** the device gates of 2026-12-10, whose self-updating screens blocked the dump past the job's
own timeout.

## 24. A path one step writes and another reads is a contract

Two conventions agreeing is not a path that exists. When one step writes a file and a later step judges it,
the path is an input on both sides and gets the same proof as any other input: name it on both sides in the
same words, have the judging step refuse when the file that arrived is not the file it was told about, and
report a missing file as NOT MEASURED naming the path - never "the step produced nothing", which is a claim
about a step made from a fact about a directory.

**Earned by:** REDLINE's capture, which wrote frames to `out/perms` because that is where the release lane
looks for them, while the capture lane's own frame check read `out/*.png`; the run printed "the capture
produced no PNG" beside eight PNGs in the artifact. And the Nur manifest address, which had to reach a
third place neither lane had counted: `stage_upload.py` copies the manifest out of the tree, so a check on
the file the two lanes were thinking about missed it (rule 36).

## 25. An assertion names the read that establishes its premise

Every assertion rests on a fact about the world: the task had finished, the screen was taken away, the
window in front was the app's. If the row did not read that fact, it is guessing, and a guess against the
app is a red the app did not earn. Read the premise in the same row, print the read, and make the row NOT
MEASURED when the premise could not be read.

Two corollaries: **a request is not a fact** - Home, a tap, a key event and an intent are things the system
may ignore, delay or satisfy differently, so a row that needs the world changed reads it back; and **the
app's own words beat the gate's inference** - when the product decides something and logs why, the row
prints that line beside its own read, because a wrong decision and a right decision read wrongly are
different fixes.

**Earned by:** four rows in the release gate tree, each of which convicted a build: a stall judged from the
word "done" in a task's ending line when the fact was when the task ended (6b279b82); a panel-after row
reading a screen it had not judged (89eeb0ae); a press with no identity check (27f9e031); and a stall leg
that pressed Home and assumed the screen was gone while the product kept it and finished its work
(5888a1c1).

## 26. Match the row's value, not the label

A check that greps the screen for the sentence denying a thing fires on the apology printed beside it. The
phrase that means "no permission dialog is showing" is also the phrase in the log line that says one was
dismissed. Match the label and the value together on one line, with the bounds the row reports - "battery
87%, 4.2V, 12C", not the word "battery" somewhere on the screen.

The same shape one level up, on a runs list: a run id, a head sha and a status do not say which workflow
ran. A claim that two runs are two runs of the same gate reads the workflow path.

**Earned by:** the device gates of 2026-12-10, and a run list that turned a push-triggered
`downloads-page.yml` on the same commit into what looked like a second, alarming copy of a gate dispatch -
`.path` said in one call what it was.

## 27. A note goes inside the branch that passed

A note printed after an assertion, outside the branch that decided it, runs whatever the assertion found.
The failing branch prints its red, nothing exits, and one line later the gate prints "no ANR" or "screen
clear" beside its own contradiction; a reader sees the reassurance last and believes it. The passing note
lives inside the branch that passed, and the failing branch ends the row. Where a row must continue after a
failure, it continues without printing anything a reader could take as a pass.

**Earned by:** the device gates of 2026-12-10, whose rows printed their pass notes after the assertion.

## 28. A row names its inputs before it judges, and a row without them is refused

A row's sentence says what it concluded. Without its inputs, a row that read nothing looks exactly like a
row that read everything. Every row prints its inputs first, in one bracket, one `name:state` pair per
input in the order it used them, with the state `read` or `refused` and nothing else - anything else prints
as `?state?` rather than passing through as if it were a state:

    PASS: [launch log: read] the opening ended on the page's own word: it said its shell was up at ...
    COULD-NOT-RUN: [strip frames: refused, launch log: read] the strip came back ...

A row called without a bracket prints no row, registers a red naming what it was called with, and says so
on stderr, so it cannot be forgotten quietly. Long lists are named by group, because the summary prints
every row's bracket and has to stay readable.

**Earned by:** the Al-Mahdi gate, 2026-12-10, where the reader had to reconstruct each row's inputs from the
echoes above it; `tests/row-inputs-test.sh` now proves both directions and a static count catches any new
row that arrives without a bracket.

## 29. A count names its surface

Two numbers printed side by side invite a reader to add them, and the sum is nonsense when they count
different things. Every count names what it counts, in the row, and a count that leaves elements out says
what it left out. When the counts are not a partition - a mixed line counted twice, a node in none - the
row says that too. The test a reader can run without the source: take the numbers on the row, add and
subtract them, and see whether the result could be true.

**Earned by:** the PRISM Arabic gate, 2026-12-10: 97 visible lines that contained 107 lines in Arabic
script and 62 still in English, all from one run. Nothing was wrong with the page - the 97 came from
`innerText` and the other two from per-node provenance.

## 30. A state that is still changing has no verdict yet

An instrument that stops looking exactly where the answer would have been looks like a reading. When a
state is still changing, wait for it to settle before calling it: record when the state last changed and
keep watching after the change that looks like the end, wait a bounded grace after that last change and
print the grace so a reader can tell "settled" from "still moving", and fail loudly when the grace expires
with the state still wrong.

**Earned by:** the Windows installer run check, 2026-12-10, which read the install directory two seconds
after the uninstaller exited, found it empty, and printed `STILL THERE` - a red for a build that was fine.
FORGE 1.0.21 had just grown a `customUnInstall` hook that removes the folder from a detached command a few
seconds later, and the check had been taught to stop waiting as soon as the folder held no files.

## 31. A guard that looks for a derived value inside the tree that derives it can never pass

If a value is stamped at deploy time, a check that greps the source tree for it is checking a tree where it
cannot exist. Point the guard at the placeholder the tree actually carries, and put the derived-value check
where the value exists - the built artifact, the served page, the release asset.

**Earned by:** `67faebe9`, 2026-12-10: one change broke four scripts the same way, the fourth being
`prism-web-deploy.yml` grepping the repo's `sw.js` for the derived id, which cannot match a placeholder
tree.

## 32. A comment between env assignments and the command ends the continuation

    VAR=1 \
    OTHER=2 \
      python3 tool.py

is one command. Put a comment line between the last assignment and `python3` and the continuation ends
there: the assignments become their own commands and `python3` runs with nothing set, and nothing in the
output says so. Comments go above the block, never inside it, and the block is proved by a stub that
prints what it received, because a stub that echoes its environment is the only thing that can tell two
identical-looking commands apart.

**Earned by:** the Al-Mahdi gate, 2026-12-10 (run 48475119096), where the second launch's strip lost its
launch label and its cap-ended state this way and the failure read as a product fault about frame colours.

## 33. No exemptions

An allowlist, a skip or an exemption is the wrong answer by default. A rule that flags a correct gate is
fixed by fixing the rule or the gate, not by teaching the rule to ignore it. And an exclusion is a claim
that the thing behind it is not a defect, so the claim has to come from the product's source, not from how
the words read on the screen.

**Earned by:** the PRISM Arabic gate, 2026-12-10, where ten text templates were briefly excluded from the
Arabic gate as "project data" - which subtracted the two real keyless defects along with the eight correct
translations. The same gate's picker was half-excluded by script and inflated a row by 34 lines on its own.

## 34. A gate that exists only inside a workflow is not a gate we have

On 2026-12-10 GitHub stopped starting runners for the private repositories on this account - a payment
failure, not an outage - and every rule in a workflow kept existing and stopped being enforced. Nothing
about a rule changes when the thing that runs it cannot start. The rules that can be checked without a
runner are checked without one: `bash tools/ci/gates-local.sh [verdict-file]` runs the lint rules and their
self-tests, `tree-check.sh` and the inert-`set -e` ratchet in a box with python3, node and git, one verdict
line each. A rule that fails its own self-test is a red, because a rule that no longer catches its planted
fault is worse than no rule. A rule that cannot run - no `android.jar` for a wrapper compile - is NOT
MEASURED, exit 3, with what it needs in the line. Never PASS.

**Earned by:** that day's runner outage, and the queue `gates-local.sh` prints per product so the number of
uncounted verdicts shrinks where someone can see it.

## 35. A gate that runs only after the push teaches the fleet instead of the lane

The same rules are available before the commit: `bash tools/ci/pre-push-consistency.sh` (`--only <name>`,
`--list`). It calls the gates' own scripts, so it does not restate a rule and may not grow one of its own;
it is the cheap subset - no network, no emulator, no build - because a check that takes minutes is a check
that gets skipped; and it fails the commit, not the fleet: exit 1 with the gate's own words, exit 3 if a
tool it needs is absent. A check that needs the network (payload freshness) runs at pack time, where a
stale copy would actually ship.

**Earned by:** 10 Dec, when one family of gates went red on sixteen consecutive pushes - about 35 of 120
failures in the day - because each push moved a string or a console copy without moving everything that
has to agree with it. The gates were right and in the wrong place.

## 36. A rule about one file is not a rule, it is a fix

A rule that names a file has already assumed which file the next defect will be in. Put checks on the
paths, not on the artifacts.

**Earned by:** the Nur manifest address, 2026-12-10, which reached a third write path neither lane had
counted (`stage_upload.py` copies the manifest out of the tree, and the tree copy is written before any
address exists). The only reason anyone found it is that the check runs on every write path rather than on
the file the lanes were thinking about.

## 37. A release is cut from a committed tree, and a build id prints beside its commit

A release built from a dirty tree is a release nobody can reproduce: the artifact exists and the tree it
came from does not. Anything unfinished goes into a stash or a branch before the payload is cut. And when a
row prints a build id, it prints the commit beside it: `466f61e` was a web build id, was read as a commit,
and no such commit exists in this repository. A build id alone is a label; the commit is the thing that can
be rebuilt.

**Earned by:** the editor lane, 2026-12-10, which had 38 keys half-built in the working tree and stashed
them rather than let a part-filled language pack into the release.

## 38. A log grep that matches the echoed script body proves nothing

A workflow step echoes its own script into the log before it runs, so a grep for a sentence the script
contains matches the script whether or not the line was ever printed by the program. Match the line's own
shape - the output of the run, without the command prefix - and print the number it carried, not the
sentence it was wrapped in.

**Earned by:** the PRISM 1.0.120 close-the-door job, 2026-12-10. A grep for `door agrees` returned the step's
own `echo "door agrees on attempt $i"` at 13:53:38 and the program's `door agrees on attempt 1` at 13:56:58
in the same result: one was the script and one was the reading, and the grep could not tell them apart.

## 39. A published artifact is confirmed at the door, and a cached door is warmed before it is read

The link a user is handed can name the previous build for up to ten minutes after a publish, because the
site's `/dl/<os>` route answers 302 with a fixed `/latest/...` location and no query string, so a
`?refresh=1` on it never reaches the worker and the 600 s feed cache answers instead. Confirm a publish by
warming the worker directly and then reading the plain route, and require both to name the new tag.

**Earned by:** LUCID 1.9.26, where `/dl/mac` answered `lucid-mac-v1.9.25` ten minutes after the release
while `aethon-dl/latest/lucid/mac?refresh=1` already answered 1.9.26; and PRISM 1.0.120, whose door read
`/latest/prism/android` and got a 302 to the new APK on the first attempt.

---

---

## 40. A built-in label carries a key, and the test for it is mechanical

A product's own label arrays - template galleries, preset menus, effect lists - are UI, and every entry in
them is resolved through the product's dictionary. An entry that carries a literal name instead of a key is
a defect in every language but the one it was typed in. Walk each built-in label array and count the
entries with no key: any keyless entry is a finding regardless of what language its words happen to be in.

**Earned by:** the PRISM Arabic gate, 2026-12-10: ten text templates, eight with keys and two with a
literal Arabic name (`prism/desk-src/app/index.html:5224` the array, `:5233`-`:5234` the entries). On the
Arabic page all ten read Arabic, so nothing looked wrong; it is the French and Japanese pages where the two
have nothing to resolve to. This is why the check cannot be an eye.

## 41. A gate that overstates is not the safe gate

Every other rule here is about a gate that says nothing, or says a thing it did not measure. The other
failure costs the same and is harder to notice, because it looks like diligence: a gate that reports a
defect that is not there. Run 48495216100 of the PRISM Arabic gate reported 62 lines still painted in
English on a page that had none; run 48496616184, same APK, same tag, same locale, reported 0. The 62 were
key caps (`<kbd>`) and language-picker names - both correct UI - and the picker was half-excluded by script,
which is the defect that inflated the row by 34 lines.

A silent gate gets caught: the release goes out broken and someone traces it back. An overstating gate is
caught only after it has spent people's time, and every time it is believed it teaches the reader to
discount the row - the same end state as the silent gate, reached more slowly. An exclusion is decided by
the element that carries the text, never by the words and never by the script they are written in, and
everything left out prints its element and its reason. A list the verdict rests on prints every member: 40
lines and "... and 22 more" is a count with an unread tail, and the tail is where the answer lives.

**Earned by:** that pair of runs, 2026-12-10, and the four days of reports the 62 lines were carried in
before anyone counted the list. The self-test for an exclusion is the planted one: put the wrong rule back
and watch the test go red - the picker rule is held by a test that feeds it a Latin-script name and expects
it left out, which with the old rule in place fails 0 != 1.

---

## 42. A value stamped at deploy time and never committed cannot be compared against the site

A build id that the deploy writes into the tree inside its own runner, and never commits back, is a record
of the last commit that touched the file - not a record of the bytes. Compare it against the live site and
the two agree only until the next deploy, then disagree forever, and the refusal is about the bookkeeping
rather than about what anybody is served.

On 10 December the LUCID payload refused to pack with "the tree would pack v3fffd7b, and the deployment
serves v1bfc5fa". The deploy had worked and the site was correct: `sw.js` carried the id of the last commit
that touched it, while the deploy stamps the tree from its content at deploy time. The same shape then bit
`version.json`, which the deploy writes from the desk package: a payload cut while the label is
deliberately one version behind its bytes (deploy under the version that has an installable build, pack at
the next one) saw one differing file and called the tree stale.

The fix is one instrument on both sides: stamp the tree from its content before comparing, using the same
tool the deploy uses, and keep the byte-for-byte comparison as the thing that refuses. A deploy-written
label is named and printed with both values rather than compared as content - and printed is the point, so
the difference is a stated fact and never a silent skip.

**Earned by:** payload runs 48585228300 and 48585586016, 2026-12-10, both after deploys that had
succeeded, and the fix in c92b422a with a self-test that feeds a one-version-behind label and expects a
pass, then removes the live copy and expects the line to say it could not be read.

---

## 43. A site may carry two version surfaces, and the gate names which one it read

A release gate that compares a package with the live site is comparing it with a *surface*, and a site
can legitimately have more than one. `alhayat-789.pages.dev` answers `/version.json` with its Android
updater's file (`versionCode`, `versionName`, `apk`, `sha256`, `size`) and keeps the web stamp the
desktop package wraps in the page's own `<meta name="build">`. Asking the first for a desktop build
stamp is asking the wrong surface, and on 2026-12-11 that failed the Al-Hayat 2.6.3 finalise with
"version.json names no build" while the page was serving `alhayat-web-2.6.7` all along.

The read has four states and they are kept apart, because collapsing any two of them is how a site
that is down passes a release gate:

- **200 with a build** - the answer; the version is compared and the build is printed.
- **200 without a build** - the file exists and belongs to another surface. Read the page's build meta
  and say which source answered and what `version.json` did carry.
- **404** - the site answers and publishes no `version.json`. Read the page's build meta and say so.
  This is a shape, not a failure: Nur's site is one.
- **anything else** - a timeout, a 5xx, a transport error. Fail closed. The fallback must never become
  the way an unreachable site passes.

Two sources tried and both silent is not a pass. A green that does not name the source it read and the
value it compared is a green nobody can check.

**Earned by:** alhayat-desktop run 48689373041, 2026-12-11, which left `alhayat-desktop-v2.6.3` a draft
for a file that was never the desktop's to carry; the fix carries a self-test that serves all four
states over real HTTP, with a port that nothing listens on as the transport failure, because `file://`
has no status codes to distinguish them.

## 44. A sentence the product says about itself is guarded by the build, the same way a page is guarded against moving past its pin

The Al-Hayat app tells a vocational centre, in both languages, that there is no certificate, no
attendance record and no server-side progress, and that the English course is not there yet. That
sentence is a promise to a third party, and a later cut can drop it by accident while every other
check stays green - the page builds, the contracts pass, the pin matches, and the claim is gone.

So the build refuses to produce a page without it: build.mjs stops with "the build lost the English
honesty line: a page without it overclaims the product" if either language disappears, or if the
page stops naming the missing course. It is the same shape as the pin guard, in the other
direction: the pin stops a page moving past its proof, and this stops a page moving past its
claims.

A guard that has not been seen to fail is a wish, so it is tested the way rule 1 asks: delete the
sentence, watch the build stop, restore it, and confirm the rebuilt page is byte-identical to the
one that was live (507183a5, 897099 bytes) so the guard costs nothing and invalidates no pin.

**Earned by:** Al-Hayat 2.6.8, 2026-12-11, where the honesty line first shipped; the guard landed
in bench-alhayat 04271ce and was proved by removing the sentence and watching the build refuse.

---

## 45. A coordinate is not a fact about the screen until it says where it starts

A page reports a control's centre in its own pixels, and the page does not begin at the top of the screen: the
wrapper pads its root by the platform insets and the WebView shrinks inside it. A tap aimed from a page rect
without that origin lands above the control - FERRY lost two verdicts to a 2-pixel miss on a 48-pixel origin, and
both verdicts read "the app opened the wrong picker". Neither was true.

So a tap is aimed in device pixels, the conversion adds the origin to the page's rect *before* the density
factor, and the gate prints the origin it used. `window.ORION_HOST.insets()` is the wrapper's own measurement in
px (MainActivity.java:347), which is why it is added after the multiplication, not before it. A gate that cannot
get the origin does not tap: an unaimed tap is COULD-NOT-RUN, never a verdict about the app.

The companion, because a near miss and a wrong control look identical afterwards: no verdict about a tap without
the page naming which control the tap reached. Ask the page what sits at the tapped point
(`document.elementFromPoint`) and print it beside the verdict.

ALMAHDY carries the origin and is the reference shape. `tools/release/gate/device-lib.sh` had a `device_tap_css`
that multiplied by density alone; it had no callers on this branch, so it was a trap rather than a live fault, and
it is deleted rather than left for the next lane to call.

## 46. A comparator reads each document from the host that owns it, and a 404 is never a value

`/version/<product>/<os>` is not served by the site at all: datumhq answers its own 404 page and redirects to the
Worker, which owns the document. A comparator that read that path off the site would compare a 404 against a
redirect - a check that looks diligent, sees nothing, and can report agreement between two absences.

The rule: each side of a comparison is read from the host that serves it, and an HTML error page, a 404, a
redirect body or an empty response is not a value to compare. If a read did not produce the document, the
comparison is COULD-NOT-RUN and says which URL it asked and what came back - status and content type, not just
"failed".

Same shape as the empty uiautomator read, the swallowed uploader exit status, the display capture that could not
see the splash, and the empty `dumpsys` that read as a missing navigation bar. Something that is not an answer
was treated as one.

## 47. A hosted runner the platform cannot acquire is not a late build, and it is not ours to wait on

2026-12-14, the desktop mac legs. Four products sat queued on `macos-15-intel` and every one ended the same way,
after 46 minutes, with GitHub's own sentence: "The job was not acquired by Runner of type hosted even after
multiple attempts". A five-label probe dispatched at one moment showed the other half: `macos-14` was cancelled
inside a second with "The configuration 'macos-14-arm64-us-default' is not supported", and `macos-15`,
`macos-latest` and `macos-13` queued with no runner. So the label is not wrong and nothing in our workflows is
cancelling anything - the platform cannot give this account a hosted macOS runner right now, and the arm64
configurations are refused at plan level rather than queued.

What follows for a release:
- A mac leg waiting is not a build in progress. Desktop ships windows and linux; the mac leg follows when GitHub
  can serve a runner, and the release note says so in the product's own words rather than treating it as late.
- Do not re-dispatch into that queue, and do not cancel a queued mac leg to "free" it: the re-dispatch goes to
  the back of the same queue and the cancel buys nothing (see the rule on a job queued with no runner).
- Do not switch the label as a workaround. On this account arm64 macOS is the configuration that is refused, so
  a switch trades a queue for a refusal.
- Cross-building is not the obstacle if the entitlement ever appears: the desktop trees carry no native modules
  (checked in prism/desk-src, lucid-desk-src and almahdy-desk-src - no sqlite, sharp, canvas, node-gyp, ffi,
  keytar or node-pty), the mac leg packages prebuilt Electron for both arches in one builder invocation, and the
  only arch-specific work is mounting and detaching each dmg, which is arch-neutral. So an arm64 runner would
  build the same two dmgs.

## 48. Prove first, publish second: a publish that happened before its proof is a publish nobody judged

2026-12-14, the PRISM site deploy, run 49389236923 at 20:48:34Z on 8b6684fb0. The step "Deploy, publish and
prove the route" uploaded, waited for the alias, read `alias serves 7127eba8...`, and only then reached its own
proof, which printed "COULD-NOT-RUN: ASSERT_PAGES_API_CONTROL is not set" and exited 3. The job went red with the
bytes already live: prism-axd.pages.dev served vc29e58d, one build ahead of both the feed and the APK, and the
desktop lane then correctly refused to package a payload that was not the page being served. The same shape as
ASSERT_PAGES_API_CONTROL before it: an upload that happens before the gate that judges it.

What the rule requires of any deploy step:
- Everything the proof needs is checked before anything is uploaded. A missing repository variable, an absent
  token, a program the proof calls: all of it is a pre-flight, and a pre-flight that fails ships nothing. A
  proof whose inputs were never there is not a red that found a bad build, it is a red that found nothing.
- If the proof can only read the deployed URL, the deploy goes to a preview address first, is proved there, and
  is promoted only if the preview passed. Al-Mahdy's site deploy is the pattern: deploy with `--branch
  preview-<tag>`, prove the page and the id on the preview host, promote after. Nothing in production changes
  when a preview fails.
- Say what a preview cannot prove, in the step that reads it. A Cloudflare preview deployment has no production
  bindings, so `/api/health` on a preview answers 500 (measured 2026-12-11 on Al-Mahdy's preview). A proof that
  needs production runs after the promote, and a readback that could not run is NOT VERIFIED through
  `gate-exit.sh` - not a red that marks a good deploy as bad.
- Never re-deploy to repair the gap. When the bytes are live and the release behind them is not, the recovery is
  the release path for that build (PRISM: rerun prism-web-release.yml), not another deploy of the same tree.

## 49. A read-back polls the artifact it grades, never a proxy for it

2026-12-15, FORGE's site gate. It polled `sw.js` until the new build id appeared there, and then immediately
hashed the served document. The service worker is a different artifact from the document and its alias lands a
moment later, so the gate hashed the previous deployment and went red on a deploy that was fine. Run by hand a
minute later, the same gate passed - which is the signature: a verdict that depends on which second it was
taken is not a verdict, and the fix is not a longer sleep.

What the rule requires:
- The thing the poll watches is the thing the row grades. If the row hashes the document, it polls the document
  for the new build id; a worker, a manifest, a feed or a redirect that carries the same id is a proxy, and a
  proxy that updates first only proves the deploy started.
- The row does not grade until its own artifact shows the new build, and it says in its output which artifact
  it waited on and which it graded, so a reader can see the two are the same.
- When the artifact never shows the new build inside the bound, the row is could-not-run with the artifact and
  the build id named - not a red about the product. A stale proxy is not evidence that the bytes are wrong.

**Earned by:** FORGE's site gate on the night of 2026-12-15, which failed a good deploy by grading the served
document after polling the service worker.

## 50. A list or a count is never reported from a view that was cut

2026-12-21, the PRISM 1.0.150 cut. Reading the new desktop release's assets to say which platforms it
carried, the reader was a grep piped into `head -5`. It saw the arm64 pair, stopped, and reported that the
release had no mac x64 build - which was about to cost an unnecessary cut, on a release that already carried
`PRISM-macOS-x64-1.0.150.dmg`. The x64 pair was further down the same list. Nothing was wrong with the
release; the view was truncated and the sentence built on it did not say so.

This is the same defect as a gate that passes because it could not look: the output was true as far as it
went, and the claim drawn from it was not.

What the rule requires:
- A list or a count is never stated from a command that can truncate. If the view can cut - `head`, `tail`,
  a `--limit`, a paginated call, a scrollback, a query with a cap - then count the lines first and print the
  count beside the list, so the reader sees whether the list is whole.
- A report that names what is absent ("only arm64", "no APK", "nothing for Windows") is a claim about the
  whole set. It needs a whole-set read: the complete list, or a count that matches the items printed.
- When the set could not be read whole, say that instead of naming what is missing: "the list was cut at
  five" is a fact; "there is no x64" is a claim that needs the whole list behind it.

**Earned by:** the PRISM 1.0.150 release read on 2026-12-21, where a `head -5` was reported as the complete
asset list and nearly cut a mac x64 build that already existed.

## 51. A gate that has never been dispatched is not a gate

2026-12-21, the Al-Mahdi 1.0.38 publish. The publish step required a gate-store run measured against
`almahdy-store-gate.pages.dev`, and refused the run it was given because that run had measured the
production store. The workflow that creates the gate store, `almahdy-gate-store.yml`, had existed on main
and had **zero runs**. It looked like coverage in every review that counted workflows; the store it was
supposed to seed had never been created by it, so the requirement could not be met by anyone.

A workflow file is a claim that a check can run. Only a run says it does.

What the rule requires:
- A required gate names the workflow that produces it, and the producing workflow has at least one run of
  its own on record. A requirement whose producer has never run is not coverage; it is a step that will
  refuse every cut until someone notices.
- When a step requires evidence from another workflow, it names that workflow in the refusal - not only the
  run id it was given - so the reader learns which workflow to dispatch rather than which id to hunt.
- Adding a requirement and adding the thing that satisfies it are one change. A requirement landed alone is
  a red queued for the next cut.

**Earned by:** the Al-Mahdi 1.0.38 publish on 2026-12-21, which could not name a green gate-store run
because the gate-store workflow had never been dispatched once.

## How this file is kept

- A new rule lands here first, with its incident and the date, in the strongest form it was learned in.
- A lane README points here and keeps only what is specific to that lane.
- A lane README that still carries its own numbered rule section is a ratchet entry, not a warning:
  `tools/ci/lint-gate-rules.py` holds the baseline per file, fails on a new one, and fails when a
  baselined one disappears without its rule arriving here.
- The hygiene workflow runs that check, so a copy that drifts is visible instead of silent.
