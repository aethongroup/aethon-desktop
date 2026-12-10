# Writing a gate

**The rules that are true of every gate live in [`gate-common/gate-rules.md`](../../../gate-common/gate-rules.md).**
This file keeps only what is specific to the release and device gates in this tree: the helpers they share,
the commands that check them, and the numbers this tree reports. Each section names the shared rule it is
an instance of, so the reason is one file away and the mechanics are here.

## The instrument pair

`read_out` keeps a probe's output and its exit status; `not_measured` prints the row and counts an
instrument fault. Both live beside the gate that uses them - copy the pair rather than inventing a third
spelling.

    if read_out adb_t shell dumpsys window; then
      printf '%s\n' "$READ_OUT" | grep -qi "Application Not Responding" && fail "..." || note "no ANR"
    else
      not_measured "the window list could not be read (${READ_ERR}), so whether an ANR was on screen is NOT MEASURED"
    fi

The shape this replaces, and why it is wrong, is shared rule 15:

    adb shell dumpsys window 2>/dev/null | grep -qi "Application Not Responding" \
      && fail "an ANR dialog is on screen" || note "no ANR"        # WRONG

## The three endings

Shared rule 16. This tree's mechanics: the `RESULT:` line carries `checks_failed=N` and `read_faults=N`
side by side, and a `NOT MEASURED:` line says the faults counted in neither direction while the failures
stand on their own. A consumer that needs to know which kind of bad it was reads those numbers, not the
exit status.

## Workflow blocks

Shared rule 17. `script:` blocks in `.github/workflows/` run one `sh -c` per line; the `.sh` files they
call do not. After editing a block:

    python3 tools/ci/lint-empty-verdict.py --rule script-lines

The `set -e` blocks that still stand that way are in `tools/ci/inert-set-e-baseline.json`, per file, as a
ratchet: converting one lowers its entry in the same commit, a baseline that shrinks without a word fails
as loudly as a new block, and a block that is gone because what it guarded went away gets a `retired` entry
saying where that went.

## Two failures that look alike and are not: billing and capacity

Both leave a run red with no work done, and they need opposite responses.

`The job was not started because recent account payments have failed or your spending limit needs to be
increased` is **billing**. The job has zero steps and fails in seconds. It happens only in private
repositories, because public repositories' runners are free and are not metered. Re-dispatching changes
nothing, and nothing inside a repository can clear it: the lever is to run the workflow in a public
repository, which is why product workflows live here (see below), or to put a card on the account.

`The job was not acquired by Runner of type hosted even after multiple attempts` is **capacity**. The job
queued, the hosted runner never came, and after the queue timeout the job is cancelled while the run reports
failure. Zero steps. Re-dispatching is the correct response, and so is waiting: it is GitHub's pool, not the
workflow.

Read the annotation before deciding. Measured on 10 December: CORTEX's macOS run 48577619615 queued from
15:13:49Z and was cancelled at 15:29:15Z with the capacity annotation, while seven private repositories
(lucid-island, overdrive, forge, datumhq, bench-alhayat, sentrix, almahdy) failed at zero steps with the
billing annotation. Same red, same afternoon, different fault, different fix.

## A guard must be able to stop the thing it guards

    python3 -c "import yaml; yaml.safe_load(open(f))"
    git add "$f" && git commit && git push

is not a guarded push. Without `set -e` the interpreter's failure is a line of output, and the next line runs
anyway: the check reported, and the thing it existed to prevent happened. Written the other way, the guard can
actually refuse:

    if ! python3 -c "import yaml; yaml.safe_load(open(f))"; then echo "not pushing: the file does not parse" >&2; exit 1; fi
    git add "$f" && git commit && git push

Measured on 10 December: an overdrive workflow file with a colon in an unquoted step name went out on a push
whose own validation had just failed, because the check and the push were one `&&` chain in a shell that was not
`set -e`. The file was corrected a minute later, which is not the point - the point is that the row which was
supposed to catch it printed a failure and changed nothing.

Same family as the rest of this book: a check that cannot change what happens next is a comment.

## Where a check sits

A check placed after the step it guards always passes, and a guard with nothing left to see is worse than no
guard, because it reports green.

ORION's ship guard is the case that named it: the guard that was meant to refuse a dirty tree ran after the
commit step, and the commit step had already emptied the tree, so the guard had nothing to look at and passed
every time. The pipeline could not have gone red for the thing the guard was named after, and nobody would
have found out from the log, because the log said green.

The question to ask of every row, before asking what it reads: what has already happened by the time this
line runs. A check belongs before the thing it protects, and a check that needs state another step destroys
belongs before that step or it is decoration. This is the sibling of "a check may not use a failed read as a
verdict": that one is about a row that reads nothing and calls it a pass, this one about a row that runs too
late to read anything at all.

## A fix that resolves the environment belongs in one place

When a fix is "resolve which environment I am in", it has to be one place both scripts ask. A script that
resolves it correctly and then calls a neighbour that does not has moved the fault, not fixed it.

ORION's ship is the case: `ship.sh` learned to use the bare mirror on an agent's machine and the checkout's own
`.git` on a runner, and then called `tools/commit-build.sh`, which still had `GIT_DIR=/downloads/orion-web.git`
hardcoded. The run passed every gate and died at the first git command of the build commit. Two scripts, one
assumption, fixed one file at a time - and the second file was only found because a run happened to reach it.

The rule: when an environment assumption is found, grep the tree for the assumption, not just the file the
traceback named. Every hit gets the same resolution or a stated reason it cannot occur on a runner.

## Dumps and probes

Shared rule 23. `uiautomator dump` waits for idle; put it under a hard timeout, prefer `--compressed`, and
say on the row that the timeout was in force. A dump that times out is NOT MEASURED naming the timeout.

## Paths between steps

Shared rule 24. The evidence for the REDLINE case is a relay and the run's artifact, not something read in
the checkout that produced it: the capture script lives in the private overdrive repository and nothing in
this tree names `out/perms`. Whoever holds that checkout can add the file and line and that paragraph
should go.

## Evidence branches that hold more than one gate's runs

Sixteen gates force-pushed their evidence into a neighbouring gate's branch, because the family was written
by copying each other and the branch name came with the copy. Each now writes its own branch (5a4977de, and
the 1127 gate in e1c3568b), but the history already written stays mixed:

    cortex512-evidence-CORTEX        also holds the runs of cortex 578, 579, 581, 584
    forge-desk1012-evidence-*        also holds the runs of forge 1013, 1014, 1015, 1016
    prism1037-evidence-PRISM         also holds the runs of prism 1038
    prism1043-evidence-PRISM         also holds the runs of prism 1044, 1045
    prism1054-evidence-PRISM         also holds the runs of prism 1055, 1060, 1061
    sentrix-android-224-evidence     also holds the runs of sentrix 225
    eon1110-evidence-*               also holds the runs of styled eon 1111
    eon-android-1123-evidence        also holds a run of eon 1127

A reader who takes one of these branches as one gate's record will find its neighbours' runs in it. None is
read by any workflow today - every gate appends to its own branch and nothing consumes them - so nothing is
misled tonight. The history was left alone rather than rewritten: an evidence branch that has been
rewritten is not evidence either.

## The rules this file used to state, and where they are now

| was | is |
| --- | --- |
| 1. A check may not use a failed read as a verdict | 15 |
| 2. Three endings, in this order | 16 |
| 3. A step's lines are separate processes | 17 |
| 4. Every dump is bounded, and says so | 23 |
| 5. A path one step writes and another reads is a contract | 24 |
| 6. Eight evidence branches hold more than one gate's runs | kept above, as the table it is |
| 7. No exemptions | 33 |
| 8. An assertion names the read that establishes its premise | 25 |
| 9. Match the row's value, not the label | 26 |
| 10. A note goes inside the branch that passed | 27 |
| 11. Every built-in label carries a key | 40 |
| 12. Two counts of one page say which surface they are on | 29 |
| 13. A gate that overstates is not the safe gate | 41 |
| 14. A release is cut from a committed tree, and a build id is printed beside its commit | 37 |
| 15. A gate that exists only inside a workflow is not a gate we have | 34 |
| 16. A state that is still changing has no verdict yet | 30 |
| 17. A gate that runs only after the push teaches the fleet instead of the lane | 35 |
| A rule about one file is not a rule, it is a fix | 36 |

## What runs without a runner

Shared rule 34. This tree's version:

    bash tools/ci/gates-local.sh [verdict-file]

It runs the thirteen lint rules and their self-tests, `tree-check.sh` and the inert-`set -e` ratchet with
nothing but python3, node and git, one verdict line each, in about twenty seconds. It prints the queue per
product on every run, because a number nobody sees does not shrink:

    product         steps in a box   device  advisory  queue
    sentrix           151       17       29         0    105
    ...
    TOTAL             668      103      123         0    442

A verdict step is a block that can print FAIL or exit 1/3. "in a box" means the step calls a script under
`tools/`, so the rule runs without a runner. "device" means it needs a phone, an emulator, a macOS runner
or the Android SDK. "advisory" is a verdict marked `advisory: <reason>` in the block: it prints and does
not gate a release, and it is named so nobody counts it as coverage. "queue" is the rest - inline,
portable, unmarked - and it is the work.

Do not work that queue as a list of 442. Work it as the verdicts that can block a release: if this verdict
is wrong, does something ship that should not, or does something fail to ship that should? Those are
converted one at a time, each with a proof, the way the twenty-one one-shell-per-line blocks were. The rest
get the advisory marker and stop being counted as coverage.

## What runs before the push

Shared rule 35.

    bash tools/ci/pre-push-consistency.sh            # everything that needs no network and no build
    bash tools/ci/pre-push-consistency.sh --only i18n # a subset, by name
    bash tools/ci/pre-push-consistency.sh --list      # what it would run

`payload-freshness.sh` is deliberately not in it: it compares the tree against a live deployment, and a
pre-push check that needs the network is the slow check that rule exists to avoid. It runs at pack time,
where a stale copy would actually ship.

## Why some product workflows live in this repository and must not be moved back

Private repositories in this org cannot start a job. The job does not fail: it never starts, and the
annotation reads "the job was not started because recent account payments have failed or your spending limit
needs to be increased". `aethongroup/aethon-desktop` is public and its runners are free, so it is the only
place a job can start.

So any product whose own repository is private builds from a workflow here that checks out the private tree
with `RELEASE_TOKEN`. That is why LUCID's, PRISM's, Cortex's and Almahdy's workflows sit in a repository that
is not the product's own, and it is why a workflow that looks like it belongs beside its product does not.
Moving one "back where it belongs" does not tidy the tree: it stops that product's gate from starting, and
the failure reads as an account problem rather than as a moved file. LUCID's island and ORION's shell are
being wired this way now.

The rule for a reader who finds this later: if a product workflow here checks out another repository, the
other repository is private, and the checkout token is the reason it works. Leave it here.

## A product that cannot report what a gate needs is not measurable, and that is a product gap

Three times on 10 December a gate row could not be measured because the app never said the thing the row
reads, and each time the row was the honest one: it refused rather than guessed.

| what the row needs | who must log it | what its absence looked like |
| --- | --- | --- |
| `insets status=` - the app's own safe-area insets | the app | `NOT MEASURED: ... the app reports no insets of its own`, and the row ends could-not-run even though the window and both system bars were read |
| `webviewfirstframe` - the WebView's first drawn frame | the app | `NOT MEASURED: no webviewfirstframe marker (the app did not report the WebView's first drawn frame)` |
| `appup nav=` / `pagepaint` - that the app was up, and when | the app | `NOT MEASURED: no appup nav= and no pagepaint marker (the app never reported being up)` |

PRISM 1.0.68 logs none of the three. LUCID logs the timing pair but not its insets.

The rule for a product lane: if a gate asks the app for a marker, the app has to print it, at a fixed name, on
every cold start. A product that cannot say when it was up, or how far it was inset, cannot be measured - and
the gate will spend the day discovering that the app was silent rather than that the app was broken. The two
look identical in a red log and they are not the same finding.

The rule for a gate: keep refusing. Do not infer an inset from the window frame, do not treat a missing marker
as zero, and do not pass on a partial reading. A row that says could-not-run is doing its job; the fix belongs
in the product, and the gate's job is to name the marker it was missing so the product lane knows what to log.
