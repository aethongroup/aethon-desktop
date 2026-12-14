# 2026-12-14 — a fixture must fail for the reason it names

## The rule

Every gate rule needs a case that makes it fail, and that case must fail **for the reason the rule exists**,
not merely reach a refusal. A case that goes red because it cannot get to the code under test proves the
refusal. It does not prove the rule.

The practical form: assert on what the failure says and on which rule produced it, never on "it exited
non-zero". And when the code under test gains a precondition — a git work tree, a lockfile, an input that did
not exist before — the fixtures have to satisfy that precondition in the same commit, or every case silently
becomes the same case.

## The three that taught it, one afternoon

- **A card check that passed because nothing happened.** The row asserted that no card carried the wrong
  text. Nothing was drawn, so nothing carried the wrong text, and it passed. It needed the positive: at least
  one card read back, carrying the right text.
- **A cancelled job read as green.** Hygiene was cancelled by another push; the run page said so and nobody
  read it, so "the reds are cleared" included a job that never ran.
- **A self-test that passed seven times by testing one thing.** `stamp-identity.mjs`'s file list moved from a
  directory walk to git. Its fixtures were plain temp directories, so every one of the seven cases hit the
  new "not a git work tree" refusal, each failed for that same reason, and the report printed seven passes.
  The fixtures are commits now.

The third is the sharpest because it looks exactly like coverage: seven cases, seven green lines, one branch.

## How to tell

Ask of any green case: **what would have to change for this to go red, and would it be the thing the rule is
about?** If the answer is "the fixture would have to stop being reachable", the case is measuring the
harness. The second question is the one that catches it: **if I broke the rule the case names, would this
still pass?** Break it in the same run and watch — that is what `--self-test` is for, and it is why a check
that cannot be made to fail for its own reason is not yet a check.
