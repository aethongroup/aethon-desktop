# Gate lessons

Things that have made a check lie, in this repository, with the evidence. Read this before writing one.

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
