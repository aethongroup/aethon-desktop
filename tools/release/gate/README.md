# Writing a gate

**The rules that are true of every gate live in [`gate-common/gate-rules.md`](../../../gate-common/gate-rules.md).** This file keeps only what is specific to the release and device gates in this tree.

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

Two cases from the Al-Mahdi gate on a real device, 2026-12-10, both an absence that would not say which
kind of absence it was:

- an empty reading became a zero: the strip's clock was read with `adb shell cut -d' ' -f1 /proc/uptime`,
  the host shell ate the quoting, the device got `cut -d -f1`, toybox refused it, the value came back
  empty, and every frame offset was then measured from zero - fourteen launches read as 53 to 281
  seconds late. A baseline is read by a command with nothing to quote, and a non-number is refused,
  never coerced to zero. Zero is a value; empty is not.
- refused inputs were counted as passes over the thing being judged: the same run's poll loop counted
  fourteen refused strips as fourteen launches in which the mark did not paint, and went red on the app.
  Refused readings are counted separately from judged ones, all-refused is could-not-run and exit 3, and
  a red needs at least one reading that actually saw the thing.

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

A block that opens with `set -e` is the same mistake wearing protection: the line sets it, its own
process exits, and the lines after it are unprotected. Twenty-one blocks in this tree stood that way on
2026-12-10 and `tools/ci/inert-set-e-baseline.json` holds them per file. Converting one lowers its entry
in the same commit; a baseline that shrinks without a word fails as loudly as a new block, and a block
that is gone because what it guarded went away gets a `retired` entry saying where that went.

Two cases, both green gates that proved nothing, both found by converting them on 2026-12-10:

- `set -o pipefail` written as its own line inside one of these blocks is not merely inert: the runner's
  dash answers `sh: 1: set: Illegal option -o pipefail`, and that error's status was discarded like every
  other line's. The gate that carried it had lost the devtools socket after the first frame and reported
  success on one frame for exactly the reason the line was added.
- `grep '^Success' update.txt` read a file that already held the previous build's `Success` line, and the
  install line that failed had its status taken by `| tee`, so a failed update matched the old build's own
  row and the step went green. Match the row the step wrote, in the file the step wrote it to.

The argument for the whole conversion, in one pair, from lucid-v50-runtime on 2026-12-10. With a stub adb
that fails the install, the script built out of that block exits 1 after a single adb call. The block
itself, run the way the runner runs it - one `sh -c` per line - ran all eleven of its adb calls: cleared
logcat, launched with monkey, took two screenshots, pulled a uiautomator dump, and finished by printing
"no fatal exception". A gate that never installed the app does not produce a weak result; it produces a
confident false one, and that is worse than a red.

## 4. Every dump is bounded, and says so

`uiautomator dump` waits for the window to go idle before it writes. A screen that updates itself - a
monitor tab rewriting its readings every second, a clock, a live counter - never goes idle, so the dump
blocks far longer than it should, sometimes indefinitely. A gate that hangs is worse than one that lies,
because nobody reads a page that never finished.

Put the dump under a hard timeout, prefer `uiautomator dump --compressed`, and say on the row that the
dump was taken under a timeout so a truncated tree is not mistaken for a small screen. A dump that times
out is a missing dump: NOT MEASURED with the timeout named, never a failed row and never an empty tree
read as an empty screen.

## 5. A path one step writes and another reads is a contract

REDLINE's capture wrote its frames to `out/perms`, because that is where the release lane looks for them,
while the capture lane's own frame check read `out/*.png`. Each lane followed its own convention, the join
between them was never checked, and the run printed "the capture produced no PNG" beside eight PNGs
sitting in the artifact. Copying the files up a level fixed that one script and taught nothing.

The evidence in this section is a relay and the run's artifact, not something read in the checkout that
produced it: the capture script lives in the private overdrive repository and nothing in this tree names
`out/perms`. Whoever holds that checkout can add the file and line and this paragraph should go.

Two conventions agreeing is not a path that exists. When one step writes a file and a later step judges
it, the path is an input on both sides and gets the same proof as any other input:

- name it on both sides, in the same words, so a reader can see the contract;
- have the judging step read the path it was told about, and refuse when the file that arrived is not the
  file it was told about;
- a file that is missing is NOT MEASURED naming the path - never "the step produced nothing", which is a
  claim about the step made from a fact about a directory.

## 6. Eight evidence branches hold more than one gate's runs

Sixteen gates force-pushed their evidence into a neighbouring gate's branch, because the family was
written by copying each other and the branch name came with the copy. Each now writes its own branch
(5a4977de, and the 1127 gate in e1c3568b), but the history already written stays mixed:

    cortex512-evidence-CORTEX        also holds the runs of cortex 578, 579, 581, 584
    forge-desk1012-evidence-*        also holds the runs of forge 1013, 1014, 1015, 1016
    prism1037-evidence-PRISM         also holds the runs of prism 1038
    prism1043-evidence-PRISM         also holds the runs of prism 1044, 1045
    prism1054-evidence-PRISM         also holds the runs of prism 1055, 1060, 1061
    sentrix-android-224-evidence     also holds the runs of sentrix 225
    eon1110-evidence-*               also holds the runs of styled eon 1111
    eon-android-1123-evidence        also holds a run of eon 1127

A reader who takes one of these branches as one gate's record will find its neighbours' runs in it. None
of them is read by any workflow today - every gate appends to its own branch and nothing consumes them -
so nothing is misled tonight. The history was left alone rather than rewritten: an evidence branch that
has been rewritten is not evidence either.


## 7. No exemptions

An allowlist, a skip or an exemption is the wrong answer by default. A rule that flags a correct gate is
fixed by fixing the rule or the gate, not by teaching the rule to ignore it.

## 8. An assertion names the read that establishes its premise

Every assertion rests on a fact about the world: the task had finished, the screen was taken away, the
window in front was the app's. If the row did not read that fact, it is guessing, and a guess that goes
against the app is a red the app did not earn.

Four rows in this tree have now failed this way, and every one of them convicted a build:

- a stall judged from the word "done" in the task's ending line, when the fact was when the task ended
  (6b279b82: a task ending at 1s was over before Home landed, 2s or more was not);
- a panel-after row reading a 360 screen it had not judged, so the failure was recorded against the wrong
  row (89eeb0ae);
- a press with no identity check, so the element at the index was pressed and the press was called done
  (27f9e031);
- a stall leg that pressed Home and then assumed the screen was gone, when the task kept its screen,
  finished its work, and the panel's return was the product working (5888a1c1).

So: the premise is read, in the same row, before the assertion runs, and the read is printed. When the
premise could not be read, the row is **NOT MEASURED** - exit 3, counted in neither direction - not red.
A red is for a fact the row observed and the app failed; anything else is the instrument talking about
itself.

Two corollaries, both learned the hard way:

- **A request is not a fact.** Home, a tap, a key event and an intent are things the system may ignore,
  delay, or satisfy differently. If the row needs the world to have changed, it reads the world back and
  requires the change it asked for - the package it started has to be the package in front.
- **The app's own words beat the gate's inference.** When the product decides something and logs why, the
  row prints that line beside its own read. A wrong decision and a right decision that read the screen
  wrongly are different fixes, and the gate cannot tell them apart from the screen alone.

## 9. Match the row's value, not the label

A check that greps the screen for the sentence denying a thing fires on the apology printed beside it. The
phrase that means "no permission dialog is showing" is also the phrase in the log line that says one was
dismissed, and in the help text of the panel that offers it. Match a label's first occurrence anywhere in a
dump and the gate is reading the app's vocabulary instead of its state.

So the assertion reads the row it means: the label and the value together, on one line, with the bounds the
row reports - "battery 87%, 4.2V, 12C", not the word "battery" somewhere on the screen. A row that prints
its value and its bounds can be judged; a label found loose in a tree cannot.

The same shape one level up, on the runs list rather than on a screen: a run id, a head sha and a status
do not say which workflow ran. On 2026-12-10 a run list read that way turned a push-triggered
`downloads-page.yml` on the same commit into what looked like a second, alarming copy of a gate dispatch.
It was checked instead of escalated, and `.path` said in one call what it was. So a claim that two runs
are two runs of the same gate reads the workflow path; a claim about a verdict reads the run's own name
and steps. The id is the label, and it is the one field that cannot tell two workflows apart.

## 10. A note goes inside the branch that passed

A note printed after an assertion, outside the branch that decided it, runs whatever the assertion found.
The failing branch prints its red, nothing exits, and one line later the gate prints "no ANR" or "screen
clear" beside its own contradiction. A reader sees the reassurance last and believes it.

So the passing note lives inside the branch that passed, and the failing branch ends the row. Where a row
must continue after a failure, it continues without printing anything a reader could take as a pass.

## 11. Every built-in label carries a key

A product's own label arrays - template galleries, preset menus, effect lists - are UI, and every entry in
them must be resolved through the product's dictionary. An entry that carries a literal name instead of a
key is a defect in every language but the one it was typed in, and the test for it is mechanical: walk each
built-in label array and count the entries with no key. Any keyless entry is a finding regardless of what
language its words happen to be in.

The reason it needs a rule rather than an eye: a keyless entry in Arabic reads as translated. The PRISM
Arabic gate found ten text templates, eight with keys and two with a literal Arabic name
(`prism/desk-src/app/index.html:5224` is the array, `:5233`-`:5234` the two entries, `:5237` is
`tpLabel=(n,k)=>k?T(k):n`, and the comment above the array says the two Arabic ones keep their literal
name). On the Arabic page all ten read Arabic, so nothing looked wrong; it is the French and Japanese
pages where the two have nothing to resolve to and stay Arabic.

And a row can hide it by excluding the element instead of judging it. Those ten were briefly excluded from
the Arabic gate as "project data", which subtracted the two real defects along with the eight correct
translations: an exclusion is a claim that the thing behind it is not a defect, so the claim has to come
from the product's source, not from how the words read to whoever is looking at the screen.

## 12. Two counts of one page say which surface they are on

A row that prints two numbers without naming what each one counts invites a reader to add them up, and the
sum is nonsense: 97 visible lines that contained 107 lines in Arabic script and 62 still in English, all
from one run of the PRISM Arabic gate on 2026-12-10. Nothing was wrong with the page. The 97 came from
innerText and the other two from per-node provenance, and the row printed them side by side as if they
described the same thing.

So every count names its surface, in the row, and a count that leaves elements out says what it left out:
"97 visible lines (innerText) | over their 288 counted text node(s)", "296 text node(s) painted, 288
counted; the 8 left out are the elements named above", "painted nodes=296". And when the counts are not a
partition - a mixed line counted in two categories, a node in none - the row says that too, because the
alternative is a reader who finds the arithmetic impossible and stops trusting every number in the row.

The test is one a reader can run without the source: take the numbers on the row, add and subtract them,
and see whether the result could be true. If it could not, the row is wrong even when every individual
number is right.

## 13. A gate that overstates is not the safe gate

Every rule above is about a gate that says nothing, or says a thing it did not measure. The other failure
costs the same and is harder to notice, because it looks like diligence: a gate that reports a defect that
is not there. Run 48495216100 of the PRISM Arabic gate reported "62 visible line(s) are still painted in
English while the page is in ar" on a page that had none. Run 48496616184, same APK, same release tag, same
device locale, reported 0. The only thing that changed between them was how the gate decided what not to
count.

The 62 were made of two kinds of text, and both were the correct UI:

  - the shortcuts panel's key caps - Space, S, Del, Ctrl, Z, Y, Alt, the arrows, brackets, M, L, ?
    (`prism/desk-src/app/index.html:909`, every key a `<kbd>`). A key label is the same word on every
    keyboard in every language; it is not a string we translate.
  - the language picker's own names - English, Afrikaans, Francais, Deutsch, Espanol, ʻŌlelo Hawaiʻi and
    the rest of `#lsel`. A picker names each language in that language. That is what a picker is for.

The picker was half-excluded, which is the actual defect: its Arabic-script options (`العربية`, `اردو`,
`پښتو`, `سنڌي`, `فارسی`) were left out and its Latin-script names were counted. The same element got two
answers because of which script the language happened to be written in, and that one asymmetry inflated the
row by 34 lines on its own.

So: an exclusion is decided by the element that carries the text, never by the words and never by the
script they are written in. `#lsel>option` is a picker name whether it reads `Deutsch` or `العربية`; a
`<kbd>` is a key cap whether it reads `Alt` or `⌥`. Everything that is left out prints its element and its
reason in the run, so a reader can disagree with the exclusion instead of taking the number on trust. And a
list the verdict rests on prints every member: 40 lines and "... and 22 more" is a count with an unread
tail, and the tail is exactly where the answer to "what is this number made of" lives.

Why this is not the safe direction to err in. A silent gate gets caught: the release goes out broken and
someone traces it back. An overstating gate is caught too, but only after it has spent people's time, and
every time it is believed it teaches the person reading it to discount the row - which is the same end
state as the silent gate, arrived at more slowly. 62 lines of untranslated UI that did not exist were
carried in a report, repeated, and acted on before anyone counted the list.

The self-test for an exclusion is the planted one: put the wrong rule back and watch the test go red. The
picker rule is held by a test that feeds it a Latin-script name and expects it left out; with the old
3-7 rule in place that test fails with 0 != 1, which is how the asymmetry was found.

## 14. A release is cut from a committed tree, and a build id is printed beside its commit

When a payload had to go out on 2026-12-10, the editor lane had 38 keys half-built in the working tree and
stashed them rather than let a part-filled language pack into the release. That is the rule, not a
convenience: a release built from a dirty tree is a release nobody can reproduce, because the artifact
exists and the tree it came from does not. Anything unfinished goes into a stash or a branch before the
payload is cut, so the artifact can be rebuilt from its sha and the gate that measures it is measuring a
tree that exists somewhere.

The same discipline applies to what a row prints. A build id that looks like a sha but is not one costs the
reader a search: `466f61e` was a web build id, was read as a commit, and no such commit exists in this
repository. So when a row prints a build id, it prints the commit beside it, and a reader can tell the two
apart without asking. A build id alone is a label; the commit is the thing that can be rebuilt.

## 15. A gate that exists only inside a workflow is not a gate we have

On 2026-12-10 GitHub stopped starting runners for the private repositories on this account - a payment
failure, not an outage - and the rules in this document kept existing and stopped being enforced. Nothing
about a rule changes when the thing that runs it cannot start. That is the point: the rules that can be
checked without a runner must be checked without one, and the ones that cannot must say so on the day
nobody can run them.

`bash tools/ci/gates-local.sh [verdict-file]` is that. It runs the thirteen lint rules and their
self-tests, tree-check.sh and the inert-set-e ratchet in a box with nothing but python3, node and git,
one verdict line each, in about twenty seconds. A rule that fails its own self-test is a red, because a
rule that no longer catches its planted fault is worse than no rule: it is a green light with nothing
behind it. A rule that cannot run - no android.jar for the wrapper compile - is NOT MEASURED, exit 3,
with what it needs in the line. Never PASS.

And the rule for a row: a gate that cannot run says NOT MEASURED and names what it needs. Not PASS, not a
red for a reason that has nothing to do with the tree, and not silence.

The queue is printed per product on every run, because a number nobody sees does not shrink:

    product         steps in a box   device  advisory  queue
    sentrix           151       17       29         0    105
    ...
    TOTAL             668      103      123         0    442

A verdict step is a block that can print FAIL or exit 1/3. "in a box" means the step calls a script under
tools/, so the rule itself runs without a runner. "device" means it needs a phone, an emulator, a macOS
runner or the Android SDK. "advisory" is a verdict marked `advisory: <reason>` in the block: it prints and
does not gate a release, and it is named so nobody counts it as coverage. "queue" is the rest - inline,
portable, unmarked - and it is the work.

Do not work that queue as a list of 442. Work it as the verdicts that can block a release: if this verdict
is wrong, does something ship that should not, or does something fail to ship that should? Those are
converted one at a time, each with a proof, the way the twenty-one one-shell-per-line blocks were. The
rest get the advisory marker and stop being counted as coverage.

## 16. A state that is still changing has no verdict yet

An instrument that stops looking exactly where the answer would have been is the most expensive kind of
wrong, because it looks like a reading. On 2026-12-10 the Windows installer run check read the install
directory two seconds after the uninstaller exited, found it empty, and printed `STILL THERE` - a red for
a build that was fine. FORGE 1.0.21 had just grown a `customUnInstall` hook (`build/installer.nsh`) that
removes the empty folder from a detached command a few seconds after the uninstaller has deleted itself,
and the check had been taught, reasonably at the time, to stop waiting as soon as the folder held no
files. Every ingredient was correct except the question of when the question ends.

The rule: **when a state is still changing, wait for it to settle before you call it.** An empty
directory during an uninstall is the moment to keep watching, not the moment to stop. Concretely, a check
that watches a state settle does three things:

- it records when the state last changed, and keeps watching after the change that looks like the end;
- its verdict waits a bounded grace after that last change (15s for the uninstall folder) and prints the
  grace it waited, so a reader can tell "settled" from "still moving";
- it fails loudly when the grace expires with the state still wrong, and prints what was there, what the
  process did, and how many entries were left.

The same shape is waiting in every lane that watches an uninstall, a deploy, a cache, a queue or a
registry key settle: a reading taken at the first quiet moment is a reading of the middle of the change.
If you own one of those checks, add the grace and prove it by watching a build you know is good - if the
row goes red on a good build, the grace is what was missing, not the product.

## 17. A gate that runs only after the push teaches the fleet instead of the lane

On 10 Dec the same family of gates went red on sixteen consecutive pushes - i18n source, i18n
half-strings, LUCID served i18n, LUCID brand names, PRISM page integrity, the deployed console, LUCID site
guard - about 35 of 120 failures in the day. Those were not 35 problems and not eight broken gates. Each
push moved a string, a brand name or a console copy without moving everything that has to agree with it.
The gates were right and in the wrong place: a lane learned about its own defect from a red run in the
fleet, minutes later, at the cost of everyone else's attention.

So the same rules are available before the commit, as one command:

    bash tools/ci/pre-push-consistency.sh            # everything that needs no network and no build
    bash tools/ci/pre-push-consistency.sh --only i18n # a subset, by name
    bash tools/ci/pre-push-consistency.sh --list      # what it would run

Three rules for that command, because a copy of a rule is a second truth:

- It calls the gates' own scripts. It does not restate a rule, and it may not grow a rule of its own.
- It is the cheap subset: no network, no emulator, no build. Thirteen rules run in about a second; a
  check that takes minutes is a check that gets skipped.
- It fails the commit, not the fleet. Exit 1 with the gate's own words; exit 3 if a tool it needs is
  absent, because that is a could-not-run, never a pass.

`payload-freshness.sh` is deliberately not in it: it compares the tree against a live deployment, and a
pre-push check that needs the network is the slow check this rule exists to avoid. It runs at pack time,
where a stale copy would actually ship.

### A rule about one file is not a rule, it is a fix

The Nur lane's manifest address had to reach a third place neither lane had counted - `stage_upload.py`
copies the manifest out of the tree, and the tree copy is written before any address exists, so a tree copy
carrying the last cut's address is the stale pin again in a new place. The only reason anyone found it is
that the check runs on every write path rather than on the file the two lanes were thinking about.

So: checks belong on the paths, not on the artefacts. A rule that names a file has already assumed which file
the next defect will be in.
