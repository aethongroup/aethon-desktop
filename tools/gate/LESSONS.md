# Gate lessons

Things that have made a check lie, in this repository, with the evidence. Read this before writing one.

## A gate is wired only when a change that should trip it has tripped it

Not "the step exists". Not "the YAML parses". Not "I ran it by hand and it passed". A gate is wired when a
change that would have failed without the fix has gone through it and passed with the fix - and the run that
proves it is the same act as shipping it.

Seen 2026-12-29, on a gate written that same afternoon: the commit that added `tools/tests/self-notes-store.mjs`
to `alhayat-room-web-deploy.yml` touched only the workflow and the test, and that workflow's `paths` named
`alhayat-room/**` alone. GitHub started nothing. The step was in the file, the test passed when run by hand,
and the gate had never executed once. It was reported as wired, because the report was written from the file
rather than from a run.

The same shape, in the same fleet, twice more that day: a step that died in 0.27s on an unset variable before
reaching its classifier (a red that measured nothing), and a gate dispatched standalone whose verdict artifact
no job in that run consumed (a green that decided nothing). In all three the file looked right and no run had
ever asked it a question it could fail.

Two corollaries worth writing beside it:

- If a check only parses, nothing ran. `node --check` answers "is this a syntax error", never "does this
  reference exist when this line runs" - a literal refactored into a self-referencing constant passed it and
  would have thrown on every request.
- A step that has never printed a line has never been exercised. A green log whose steps are all names and no
  output is a description of intent, not a measurement.

What to do instead: plant the failure. Make the change that should trip the gate, watch it trip, then keep the
fix. When the gate's own trigger is what you are fixing, the push that adds the trigger is the proof - it
fires the run, and that run executing the step is the evidence, in the same act.

## A check that decides against a moving reference settles it, and says which one it read

Two kinds of check, and the difference is what they are allowed to do with a read:

- A DECIDER answers a question about the tree, the deploy or the release, and its answer is acted on. It must
  SETTLE the reference it decides against - the deployment's own address rather than the alias, this run's
  commit rather than main, the document as it is now rather than the one a cached read returned - and it must
  PRINT the address or the commit it read, in the same output as its verdict. A decider that reads once and
  moves on has decided against whatever answered first.
- A REPORTER may read once. It must say what it read and when it read it, and it must not let a stale or
  single read become a verdict about anything else. Its output is a measurement with a timestamp, never a
  colour.

Four costumes this wore on 2026-12-29 and 2026-12-30, all in this repository, all with the same shape:

1. A SHALLOW CLONE READ AS AN ABSENCE. A gate ran `git show <base>:<file>`, the shallow clone exited 128
   because the base was not fetched, and the grep on the empty stream answered "the key is not there" - a
   finding about the tree produced by a read that never happened. The decider never printed the commit it
   read, so nothing in the log could tell the two apart. Fix: fetch the base, and print it.

2. A TAGLESS LOCATION COMPARED AGAINST A TAG. A disagreement flag compared a route's Location against the
   tag it expected; a row whose Location carries no tag compared unequal every time, so the flag fired on
   every generation and stopped meaning anything. A comparison that cannot tell "different" from "absent"
   is not a decision, it is a coin.

3. A TIMESTAMP THAT CANNOT SEE A RE-UPLOAD. A feed-due rule compared the release's timestamp with the
   document's, and the three PRISM installers were replaced at 20:31-20:32Z under a release published at
   18:44:02Z. The rule was right about the release and blind to the bytes, and the document it cleared
   named digests for files that no longer existed.

4. A RED ABOUT HOSTNAMES THE WORKFLOW NEVER NAMES. A gate reported a disagreement between two hosts, one of
   which the workflow it ran in does not mention. A decider that reads a reference it cannot name in its own
   output has not settled anything; it has reported an opinion about a place.

What to do: for every check that reads a deployment, an alias, a published record or a git base, write down
which of the two it is, make a decider settle and print its reference, and give it a fixture that points it
at a DIFFERENT reference and watches it say so. A fixture that only feeds the same reference twice certifies
the shape it happens to test.

## A screen's fields are found by what they are, not by what they say - and nothing is typed when there is no box

Three rules that cost a day between them, all learned inside one script and then relearned by a workflow that
never read it.

1. FIND A FIELD BY ITS KIND. `alhayat-room-behaviours-drive.sh` records the history: the 1.5.248 drive looked
   for `field:name`, `field:pin` and `ادخل الغرفة` - "labels this page has never carried" - so its first tap
   failed, the text went wherever focus already was, and every step after it was aimed at a screen nobody had
   entered. The 1.5.251 drive then looked for `اكتب اسمك`, which that page had stopped saying. What works is
   uiautomator's EditText nodes, taken in order (`tools/android/edit-field.py`), because that is a fact about
   the screen rather than about a version of the page.

2. NOTHING IS TYPED WHEN THERE IS NO BOX. `adb shell input text` goes to whatever holds focus. Measured
   2026-12-29 on run 52559485239: the share-probe workflow still tapped the two labels, the taps missed, and
   the account name, the PIN and the share file name all went into the same field - the frames read
   "khtibar2631730918" and then "khtibar2631730918share.tx", with the first keystroke lost to a field that did
   not have focus yet. A missing box is COULD-NOT-RUN with its own sentence, never a verdict about the app.

3. A DOWNSTREAM ABSENCE IS NOT A FINDING WHEN THE UPSTREAM STATE WAS NEVER REACHED. That same run ended
   "no share control on any file row, so nothing was shared" - true, and pointing at the app, while the harness
   had never left the entry screen. So a gate that signs in must ASSERT it is past the sign-in screen (no
   editable box remains, or the screen it expects is there) before it says anything about what comes after.
   The most expensive wrong answer is the one that reads as a finding about the product.

THE SHAPE TO COPY, written twice by people who had already been burned: a LIST of labels with a refusal when
none is present (`.github/workflows/alhayat-room-android-frames.yml`: `tap_labels "field:name" "اسمك إيه؟" "Your
name"`, and exit 3 with "no name field was on the glass" when none matched), and the if/then/else that says what
it did (`.github/workflows/alhayat-room-native-build.yml`: `if tap "field:name"; then ...; else say "the name field
is not here"`). Neither types when it found nothing. Two independent implementations of one rule is the strongest
argument the rule has - and it is why "we already knew this" is not a defence for the gates that did not copy it.

AND THE REASON THESE HAD TO BE WRITTEN DOWN TWICE: the lesson existed, in a comment inside one drive script,
and the workflow that needed it never opened that file. A rule that lives only where it was learned is a rule
that gets relearned at the cost of a day. If a gate does something a comment had to explain once, the comment
belongs here.

## A counting grep is a failing command, not a query

`grep -c` exits 1 when the count is zero. Under `set -e` bash stops on that line, and pwsh 7 turns a native
command's non-zero exit into a terminating error, so the step dies **before it can reach its own verdict** -
and the run then reports the exit code of the count as if it were the verdict.

Seen on 12 December: `windows-self-update-proof.yml` printed `COULD-NOT-RUN: this product's shell does not
write update.log` and then `Process completed with exit code 1`. Three dispatches read as a failed update
because of it.

Consume the status: `if grep -q PATTERN file; then ...; fi`, `grep -c PATTERN file || true`, or
`N=$(grep -c PATTERN file || true)`.

## A gate that cannot measure must not borrow the words of a fact it never established

"Release not found", "HTTP 403", "cancelled", "no log file" are all voices saying *I was not allowed to
look*. Report that, and decide from what **could** be measured. Exit 3 exists for this: nothing failed, but
nothing was measured either.

Seen 12 December: `version-has-release.sh` exited 3 while thirteen legacy payload records named no version,
and every web deploy was blocked by a gap in the record rather than by a fact about the release.

## A gate that cannot measure must not report as a failure either

The other direction of the same rule. A missing instrument is not a failed update. Record it, carry it
forward, and end the run green with a warning that says no measurement was taken - the exit code is what
people read, and a step that dies before its verdict will always look like the verdict was bad.

## Compare against something derived, never against a copy

Seen 12 December: the site guard compared the live site against the `const C` checked into `sw.js`, which the
deploy overwrites with the id the tree hashes to. It could not pass on any commit. A hand-held expected value
goes stale silently and then either fails forever or gets relaxed to match whatever is there.

## Two gates each waiting on the other is a deadlock by construction

Seen 12 December, twice in one night: the payload refused to pack until the site served its tree, while the
site could only be deployed from that payload; then the web deploy refused a version with no desktop release
while the desktop cut refused until the site served that version. One failed run anywhere left both sides
waiting, and a person had to break it by hand.

Each gate should compare against a fact that does not depend on the other gate's success: the payload records
the commit it was packed from, and the deploy reads that back after the upload.

## A failed run must leave the tree as it found it

A release chain that moves a version label before the artifact exists leaves a label nothing can satisfy when
the pack fails. Write the file, pack, publish, read the assets back, and only then commit the label.

## A rule with no fixture that makes it fail has never been seen working

Every refusal needs a case that fires it, and at least one control that shows the check can also pass - a
case that fails on everything is a wall, not a comparison.

## A grep's exit status is a command, not a query (2026-12-12)

A counting grep kills the step before the step reaches its verdict: `n=$(grep -c x f)` under `set -e`,
or `grep -q x f` in a pipeline under `set -o pipefail`, exits with grep's status (1 when it matched
nothing). The count is never printed. What people read is a red step, and the words of the failure
belong to grep, not to the thing being checked.

`node tools/gate/grep-status.mjs .github/workflows/*.yml` reads every `run:` block per step and puts
each grep in one class: `branch` (the status is a condition - `if`, `while`, `!`, `&&`, or an explicit
`|| { echo FAIL; exit 1; }`), `discarded` (`|| true`, `|| :`), `substituted` (the output is used and the
status is not the step's), `captured` (an assignment carries grep's status), `piped` (fatal only under
pipefail), `bare` (nothing consumes it). It exits 3 when it cannot read a step, 1 when a candidate can
end its step early, 0 when nothing here can.

**The finding, stated as a number I can stand behind and no more.** On the tree of 2026-12-12 it read
652 grep calls in 428 steps: 284 branch, 93 discarded, 84 substituted, 138 piped, 53 bare, and 51 rows
where the parser says the status could end the step before any comparison. Those 51 are *candidates*,
not defects: each one needs its step read to know whether a zero-match is a real failure or the
intended refusal. `done < <(grep -v '^#' "$MANIFEST")` is flagged and is harmless; a bare
`grep -E "versionCode $VCODE|..." "$G"` used as a stamp check is the real shape of the bug.

Why there is no single total: the first pass of this parser said 357 of 653, and every one of those
extra rows was the parser's own blindness - a `|| true` on the continuation line, `|| { echo FAIL; exit
1; }` read as a leak, `echo "$(grep -vc ...)"` read as a bare command. A count from a reader that
cannot see those three shapes is worth less than no count. Add a class before you add a number.

Most of the remaining rows sit outside this lane's tree (cortex, eon, forge, prism, orion, almahdy,
appgallery). Report them; do not edit another lane's workflow to change its outcome.

## A shell exit code is not a verdict (2026-12-12)

The rule was already written here when I broke it: a check that cannot measure must not borrow the words
of a fact it never established. The LUCID device gate gained a guard that samples the pixels under the
point it is about to tap, to prove the recorded send-button rect is still the send button. It called
python with PIL. The runner has no PIL. The python died, the shell saw a non-zero exit, and the guard
reported "the send button is not under the recorded point" - a fact about the app, produced by a
measurement that never ran.

Two lessons, and the second is the one that outlives the bug:

1. A guard has three endings, not two: passed, refused, and could not look. They are different words and
   different exits. `if [ $? -ne 0 ]` collapses all three into one, and the one it picks is always the
   loudest.
2. The rule was in this file and still got broken within a commit, by the person who had just quoted it.
   A rule that lives in a document is a rule for whoever remembers it. A rule that lives in the tool - a
   helper that returns 3 for could-not-measure and refuses to be read as 1 - is a rule for everyone. Put
   the distinction in the code that runs, not in the note beside it.

The same night produced the threshold version: the guard's 0.30 accent share passed both the send button
and the voice button, because the composer carries a violet focus ring and the voice button sits inside
it. A threshold that passes both points is not a threshold. The real values, measured on the frame the
gate had just taken: 0.92 for the send control, 0.68 for the voice button. Pick the number from two
measured points, and write both beside it.

## A page that lags its own feed is quieter than a red run (2026-12-17)

DATUM hub, 2026-12-17: the web job died at "Stamp the build this page is" on `ui/build.json: No such file
or directory`. The hub source is checked out into `datum-hub/` and the publish step runs there, but the
stamp still wrote to `ui/` at the workspace root - one path that predates the source moving to its own
checkout. Four runs went red (#44, #46, #47, with #45 cancelled) and in each of them the other five jobs
were green, because none of them touch that path.

The red runs were the loud half. The quiet half: the page had not moved since #43 at 11:07:15Z, so
https://datum-hub-4o8.pages.dev/build.json still said version 1.1.11 / commit 2bd6480 while the feed route
it reads answered 1.1.14. A page four releases behind the feed, with a green check on the job that would
have caught it, is the same failure with nobody looking at it.

The lesson is not "watch the runs". The web job does compare the route with the page - but only with the
page it is about to publish, inside the job that died. Nothing reads the DEPLOYED page's own build.json
and compares it with the feed. A red run asks a person for attention; a lagging page asks for nothing, so
the lag needs its own gate: read the live page's version against the route on a schedule, not only inside
the job that would have republished it.

The same family, one step earlier: an installed app compares versions, so a payload cut at an unchanged
label is refused by its own guard and the release reaches nobody. ident web run #27 on 773e59c is the
case - the tree derived v19d78a8 while the site served v6d8de90, both labelled 2.2.61, and the guard
refused before deploying. That one was loud because a guard read the label. Where no guard reads it, the
same cut ships nothing and says nothing, which is why the label is gated at the cut, not at the install.

## On windows-2022 a pwsh step's exit code is not the carrier

`exit 3` inside a `shell: pwsh` step does not reach the annotation. Measured twice on 2026-12-29, on
desktop-silent-install-diagnose.yml: runs 52540296705 and 52540936467 both printed
`=== exiting 3 (could-not-run), LASTEXITCODE=3` and the runner recorded `Process completed with exit code 1`.

So on that platform the could-not-run distinction does not exist unless something writes it down. Every Windows gate
that exits 3 expecting to be told apart from a failure is being read as a plain failure - and, in the other
direction, a gate that exits 1 for could-not-run is indistinguishable from a real red.

The fix is the shape the motw gate already has, and the reason its distinction works: the pwsh wrapper reads
`$LASTEXITCODE` itself and writes `ev/verdict.txt` and the run summary, so the verdict is a file a reader can open
rather than a number the runner may replace. A gate that only exits 3 is a gate whose could-not-run is invisible on
Windows.

The same family as the wiring entry above: a signal that never reaches the thing that decides. A step that prints
its verdict and a step that exits with it are different steps, and only the first survives the platform.

## The lesson, the fix, and the mechanism that keeps the fix honest - all three in one file

This entry sits beside the exit-code entries above on purpose: they are one family, and this is the only case found
so far where all three parts are present in one file instead of scattered across a workflow, a comment and a habit.

android/e2e/run.sh in aethongroup/overdrive met the "found it by its words" defect on 10 December and wrote the
post-mortem into the script itself, above the helper that replaced it:

    # Tapping by the control's own id, not by its words. On 10 Dec this script looked for "Overlay style", "Overlay
    # refresh" and "Show overlay" while it was sitting on the Monitor screen; all three live on the FPS tab, so every
    # lookup came back empty, nothing was tapped, and the run photographed a launcher and reported it as the overlay.

Three things in that one paragraph. The MEASUREMENT, with the date, naming what was searched for, where the controls
actually were, and what the frame turned out to be. The FIX, which is a change of kind rather than of string:
tap_id() matches `resource-id`, so the tap cannot be fooled by a translation, a rename or a screen the run was not
on. And the MECHANISM, because the same file's last line makes a recorded problem a red run - "A run that recorded
problems is a red run. Until now problems.txt was written and nothing read it, so a capture that found a defect (or
could not reach a screen) finished green and the verdict lived in a text file nobody opened."

The order matters. A fix without the mechanism decays, because the next edit can reintroduce the defect and nothing
says so; a mechanism without the lesson becomes a rule nobody can argue with. This file has all three.

What a sweep around it found (2026-12-29, eleven repos, workflow files read one by one): nobody types into an input
found by text - that half of the defect does not exist in those repos. The label-tap half does, in PRISM (58
`ui.py tap '<visible text>'` calls, seven of them carrying `|| true`) and in overdrive, where it is confined to style
cells and every miss is recorded and red. So the shape to look for is not "a text match", it is a text match with
nothing after it that can fail.

## A green on head N proves commits 1..N together, not each one

2026-12-29: a commit that wired a check into gate-selftests.yml was pushed as
1a99e8d5 and its run 52567095535 was CANCELLED a second later by the concurrency
group, because another lane pushed 5a49a68c. The run that proved the wiring was the
later head, and it was valid only because that head carried the change.

So when a run is cancelled by the concurrency group, the proof belongs to the head
that survived, and that is only valid if the surviving head CONTAINS the change.
Quote the head and check the change is an ancestor of it: `git merge-base
--is-ancestor <change> <head>`. A run id is not evidence of a change unless the
change is in it - the same rule as everything else here, one layer up.

## A packaged page must not fall back to a development host - and the sweep found none, which is the result

2026-12-29: after the room app's sign-in could not be driven for two days, the reading from
source was that its page posts to http://127.0.0.1:8100, a port nothing in the app listens on,
because ROOM is computed from location.protocol and a packaged page loads over http. The
sweep across every product's page bundle named exactly one candidate: this one.

IT WAS WRONG, and the reason is the rule: THE PACKAGED PAGE IS NOT THE SOURCE PAGE. The room
app's build runs bundle-page.py, which calls tools/release/room_base.py - the module written
on 2026-12-22 for this exact defect in the desktop package - and that module rewrites every
`const ROOM` carrying the fallback and injects `<script>window.AH_ROOM_BASE="https://...">`.
Running the same bundler with the same arguments shows the declaration reads
`const ROOM = (window.AH_ROOM_BASE || (... "http://127.0.0.1:8100" ...))`: the dead branch is
still text, and the injected base wins. The device agreed - nothing listening on 8100 - but
that is consistent with the page never asking.

So: THE SWEEP'S ANSWER IS ZERO PRODUCTS. Recorded as a result, not as an absence of one. The
class is real and the module that prevents it is real; neither product currently ships it.
The latent branch stays in the room page behind the injected base, and app.js:1172's comment
("the local port stays reachable by hand") is what would invite someone to remove the base -
hardening, one day, and the branch should be REMOVED rather than re-commented: a comment that
explains why a dangerous branch is safe is weaker than not having the branch.

The general form: before claiming what a package does, RUN THE BUILDER and read the artifact
it produces. Reading the source page and inferring the package is the same mistake as reading
a function and inferring its output.

## A measurement is only as good as its population (2026-12-29)

On 28 December a sweep reported "28 release scripts read $? after a pipe, and the reading is tail
status", and the number travelled for a day as a count of defects. Read by hand the next evening,
all 34 files the rule matched read `$?` after a command with NO PIPE AT IT - the pipe was somewhere
else in the file, which is what the pattern had matched. The defect set was EMPTY.

The population was wrong, not the arithmetic. "Scripts that contain a pipe and read $?" is not
"scripts that read a pipe's status", and the second set is the one with the defect in it. A count
of the wrong population is worse than no count, because it carries the authority of a number and
nobody re-derives it.

So: before quoting a count, say what population it counted and check that it is the one the claim
is about. And when a count is going to be used more than once, make the measurement a check with a
fixture that makes it fire - tools/ci/check-status-after-pipe.py is that check for this one, and it
prints nothing on 755 shell files, which is only worth something because its fixture proves it can
print something.

## A helper duplicated into a script is a fix that has already been half-applied (2026-12-29)

On 29 December the ORION install step's heartbeat printed "the first boot of the installed system:
8104s of 5400s". Two populations in one number: 8104 was the age of the whole script and 5400 was
the ceiling of the stage the label named. Three readers took the natural reading - the first boot
has run half again past its bound - and one of them reported to the fleet that the first boot's
ceiling does not bite. It does bite: install-test.sh compares the stage's own elapsed against
FB_CEIL and breaks out of the wait.

The line was computed in TWO places. tools/ci/phase.sh computes it for the scripts that source it,
and build/install-test.sh carries a private copy of the same arithmetic. Fixing one would have left
the other printing the misleading number with total confidence, and nothing would have said which
copy a given heartbeat came from.

So: when a fix lands on a computation, first find out how many places compute it. If the answer is
more than one, unifying them is part of the fix, not a tidy-up afterwards - and the fixture should
prove the one copy with the case that produced the defect (here: a stage that starts long after the
script does, which is the case that made the two ages look like one number).

Assert the absence of the wrong sentence as well as the presence of the right one. "8104s of 5400s
never appears" is the assertion that would have caught this; "240s of 5400s appears" would not, and
the wrong sentence is what misled three readers in one night.

## An exit code you inverted reports the opposite with total confidence (2026-12-29)

The STASH lane inverted `git diff --quiet`, which exits 0 when there is NO difference. Its check then
printed "differs" beside the files that had landed and nothing beside the two that had not. The
conclusion was right and the reasoning that produced it was backwards, and nothing in the output
looked wrong: a list of file names with a word beside some of them reads as a report either way.

What caught it was a second, independent reading of the same fact printed directly beneath it - the
stat line - and then a hash of main's blobs rather than a re-run of the same loop. Re-running a
backwards check confirms the backwards answer.

So: every gate in this fleet reads an exit code somewhere, and "quiet means no difference" is exactly
the convention that is obvious right up until it is inverted. When a check's answer matters, put a
second reading of the same fact next to the first, by a different route - a stat, a hash, a count
taken from the other end - so the two can contradict each other. The failure mode this belongs to is
not "the check cannot say no"; it is "the check says no when the answer is yes", which no amount of
confidence in the output can distinguish from being right.

## A patch carries a file's mode only if its diff says so (2026-12-29)

the-cap-belongs-to-one-action changes tools/ci/workflow-expression-cap.py, which is 100755 in the tree,
and its diff carries no mode line. Git then takes the result as 100644, and `git apply --check` says so
in one warning line that is easy to read past: "has type 100755, expected 100644". Applied as-is, a
checker loses its executable bit silently - and nothing breaks today, because hygiene-checks.yml runs it
as `python3 tools/ci/workflow-expression-cap.py`. The day somebody writes `./tools/ci/...`, it becomes a
red that nobody connects to a patch about a character cap.

Silent drift in a file's mode is the same family as an artifact name that claims a build it does not
hold: a fact about the file that the change did not intend to make and did not say.

So: a patch carries the mode only if the diff says so, and a diff without a mode line means git decides.
The check is one command before landing and one after committing:

    git apply --check <patch>            # a "type 100755, expected 100644" line is a mode change
    git ls-files -s tools/ci/<the file>  # 100755 <blob> 0 <path> is evidence; "the mode was kept" is not

Put the second command's output in the commit message when the mode is meant to stay. It costs one line
and it lets the next reader compare rather than trust.

## The annotation is the only artifact readable without a token (2026-12-29)

Three lanes hit this in one night without comparing notes, which is what makes it a rule rather than an
accident.

1. A gate-vs-base job annotated "the step failed" where the step itself had said exactly which row and
   why. The annotation was a paraphrase of the wrapper, not the evidence.
2. The android-emu composite action annotated the runner's "process failed with exit code 3" where the
   script had exited 3 on a named branch with a sentence naming the branch.
3. STASH's step 13 died after twelve minutes and the reason existed only in a job log that nobody
   without admin can open - so from outside, the run was simply red.

The rule underneath: an annotation that reports the wrapper's sentence instead of the step's evidence is
a check that cannot say what it saw. And the annotation is the ONLY artifact a reader without a token
gets - the log is behind auth, the artifact needs a download, the annotation is on the page. So whatever
a probe knows when it gives up has to be in the annotation, or it is not known to the person who will
read this tomorrow.

A could-not-measure that annotates generically is worse than one that annotates nothing, because it
looks like information. When a step gives up, its annotation carries the sentence it printed, the row it
was on, and the number it got - not "see the log".

## Transport and addressing are two different faults, and a library only fixes the first

2026-12-29, the browser driver in tools/android/page-signin.mjs, four faults in one evening:
1. the devtools address was rebuilt shorter than Chrome printed it - a 404;
2. `this.ws.write` on the ws module, which sends and does not write;
3. websocket messages framed by hand and then sent through the library, which frames again - every
   request went out as bytes inside a message that was already framed, and Chrome answered none;
4. `sessionId` spread inside `params` instead of sitting beside `method`, so every command went to the
   browser target instead of the page's session - and the driver reported "unreadable", with no
   exceptions and NO CONSOLE, which was the tell: the page's own boot line never arrived because the
   session that would have carried it was never spoken to.

THE FIRST THREE ARE TRANSPORT. The third is why the rule "let the library do the transport" was
written, and swapping to the library fixed them. THE FOURTH IS ADDRESSING - which target a command is
sent to - and it survived the swap, because a websocket library frames and delivers messages; it does
not know what a devtools session is. So "use a library" is the right answer to transport faults and
no answer at all to addressing ones, and a lane that fixes three transport faults and concludes the
driver is sound will meet the fourth on its own.

The instrument rule from the same night, again: a refusal must carry what it saw. Each of these four
was found by making the driver print more (URL, readyState, history, document sizes, exceptions,
console) and then reading the print - not by reading the code.

## Two gates can read one set of keys in opposite directions, and a deploy is where that is found

2026-12-30, twice in one night, each time a change made to satisfy one gate and stopped by the next one
that reads the same files:
1. CORTEX's dead key was removed from the de, es and fa packs and from the English source. The i18n source
   gate went green. pack-provenance refused, because the records beside those packs still described the
   bytes the packs no longer held - run 52701801125, "3 de/es/fa records describe bytes their pack no
   longer has".
2. LUCID's missing key went the other way. "3D rendering is unavailable here." was added to
   lucid-web/i18n-src.json, which is the source the i18n source gate holds packs to; that gate went green,
   and i18n-key-parity - which asks the opposite question, whether every source key reached the packs -
   refused it in 103 of 104 packs and stopped the LUCID deploy at "The gates a deploy runs first"
   (run 52713079507).

The two gates in the second case are not redundant and neither is wrong: one asks "does every key a pack
carries exist in the source", the other asks "does every key the source carries exist in the packs". A key
set changed in one direction satisfies one and fails the other, and the failure surfaces last in the deploy,
which is the most expensive place to find it.

The rule underneath: a commit that changes a key's set has to satisfy every gate that reads that set, in
that same commit - source, packs, and the records that describe the packs. When two gates read the same set
in opposite directions, the fix belongs in the commit that adds or removes the key, not in the deploy that
discovers it hours later. Reading the gate list before editing the set is cheaper than reading three red
runs after.


## A report of a file must account for the whole file, or it is a report of the part that fitted.

Measured 2026-12-30, on a file I had open and had every means to read. The Al-Hayat room APK's
`assets/build-identity.json` is written with `sort_keys=True`, so its keys run `build, builtAt, capabilities,
commit, pageStamp, payload, ...` - and the `capabilities` array is six rules and about a hundred lines. I read
the first forty lines, reached the end of that array, and reported that the identity "carries no commit, no
version and no payload digest". It carries all three, in the fields immediately after the array, and I had
already sent the conclusion to the person who was about to act on it.

Nothing was hidden and nothing was truncated by the tool: the reader stopped early and described the shape of
what it had read as the shape of the file. That is the same fault as a red about a host nobody named, in a
different costume - a claim about a file is a claim about all of it, and "the document carries no X" is not
established by not having reached X yet.

  before saying a document lacks a field, read the whole document and print its keys; `jq 'keys'` or
  `python3 -c 'import json,sys; print(sorted(json.load(open(sys.argv[1]))))'` costs one call and settles it.
  A file whose fields are sorted alphabetically puts the biggest array exactly where the reader gives up.

The cost of the mistake was small only because the correction went out in the same minute: a plan had already
been approved on the wrong premise (add a commit to the identity) and had to be re-cut to what it actually is
(read the three fields that were already there). A wrong fact inside a right plan is still a wrong plan.


## A default every step inherits turns one bad line into a job-wide outage

Measured 2026-12-30, orion-os build-iso.yml, run 52723256174. The job declared
`defaults: run: shell: bash tools/ci/tee-step.sh {0}` - a path inside the
repository - and its first step, "What this run is for, in one line", runs BEFORE
actions/checkout. The step therefore ran in a workspace with no repository in it:

    /usr/bin/bash: tools/ci/tee-step.sh: No such file or directory
    ##[error]Process completed with exit code 127

The checkout step was then SKIPPED, not failed, and every step after it with it.
A disc dispatched to prove four Android rows stopped in four minutes on an echo,
and the job's own report read as if seven steps had seven problems.

Two things make this a rule rather than an anecdote.

The first is the default. One line at the top of a job is inherited by every
step, so a wrong line there does not fail once - it fails everywhere, and each
failure looks local. A default is the widest blast radius a workflow line can
have.

The second is the skipped dependency. When a step fails before a `uses:` step,
the `uses:` step is skipped rather than failed, so nothing in the run says "the
checkout never happened". Every later step reports the consequence as its own
problem. That is the opposite of a gate that names the thing that broke.

The shape also hides well: the step it broke only ran when a note was supplied,
so dispatches without a note skipped it and never met the wrapper. The first run
that said what it was for was the first one to fail this way.

Swept the same day, and the fleet is clean apart from this one: aethon-desktop
has no workflow whose default shell names a repository path, and orion-os has
exactly one - build-iso.yml - which was the one that failed and is fixed. The
sweep is the check to run after adding any default: for each workflow, does a
`defaults.run.shell` name a repository path, and does any `run:` step come before
the checkout that would put that path there.

Fixed with `shell: bash` on the one step that runs before the checkout. The
general fix, where a job has many such steps, is to move the checkout first.

## A lane's push scope is a fact it reads before it cuts a patch, not one it discovers at the push

Measured 2026-12-30: three patches were applied to aethongroup/overdrive, verified, committed -
and the push answered "remote: Permission to aethongroup/overdrive.git denied", HTTP 403,
twice. The commits were right and they could not land. The lane that cut them and the lane that
pushes them were not the same lane, and nothing said so until the last step of the work.

The API is not the instrument. `GET /repos/{owner}/{repo}` answers `.permissions.push: true`
for that token, because the field reports the ACCOUNT's role on the repository, not what the
token was granted. A fine-grained token can hold Contents: read while its account is an admin,
and the API will say push: true while git says 403. Two different questions with one word.

`git push --dry-run` is the instrument: it authenticates the write path against the remote and
reports the refusal, and it writes nothing - no branch, no object, no tag. tools/ci/can-push.sh
wraps it, exits 0 can write / 1 refused / 3 could not tell, and prints the sentence that keeps
the two questions apart.

Run it in the lane's first minute, against every repository the patch will touch. A refusal
found then is a routing decision; found at the push it is lost work that looks like a defect in
the patch.

## A fixture for a fixed condition is run against the broken condition first

Measured 2026-12-30, twice in one day. The mark-clearing condition in downloads-page.yml had a clause that
could not be true in the run that mattered, and the fix was one line. The fixture for it plants the OLD
expression and requires the evaluator to refuse the same shape the fix now allows - because a fixture that
only drives the new expression certifies whichever shape it happened to test, and that is how the clause
survived two corrections.

The same shape one level down: the carrier audit could declare one meta name, so LUCID's second build meta
was reported UNDECLARED for weeks. The change that allows a second name is exactly the change that could
stop the first name being required, so the cases were written both ways - two names declared and present is
clean, and two names declared with one missing is still a finding.

The rule: when a condition or a declaration changes, the fixture runs against the broken version and must
fail there. A green that has never been red at the thing it was written for is a green about the fixture.

## An API refusal is not a log that cannot be read

Measured 2026-12-30 on ORION ISO run 52724793225. A disc built for eighteen minutes and failed in one step,
and the failing step's own lines could not be fetched: the REST job-log endpoint answered "Must have admin
rights to Repository" (403), and the artifact downloads answered 401 to an unauthenticated caller. That reads
like the log is unreachable, and the run sat unexplained for an hour on that reading.

It is not the same thing. github.com's own run page renders the same log through a different path, and a
signed-in browser session read it in one page load: the last lines named the hook, the line number and the
exact error, which turned an opaque eighteen-minute failure into a one-line permission bug.

The rule: when a red looks opaque, the API's refusal to serve the log says something about the credential and
nothing about the log. Open the run page before concluding a failure cannot be read - and when a step's words
matter to whoever dispatches next, put them in the job summary as well as the artifact, because a summary is
readable by everyone who can see the run and an artifact is not.
