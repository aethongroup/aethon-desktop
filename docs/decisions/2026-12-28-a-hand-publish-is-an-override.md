# 2026-12-28 — a hand-publish is an override, and it says so in the release

## The fact

At 09:41:44Z and 09:41:45Z, `alhayat-room-android-v1.5.327` and `alhayat-room-android-v1.5.328`
went public. Their own publish steps had failed at 09:25:25Z and 09:37:31Z and neither run published
them. A lane holding `RELEASE_TOKEN` flipped both by API, on an explicit instruction, because the
identity checks had already passed on exactly those bytes and the provenance guard had refused the
two objects for their shape.

The act was defensible. The silence was not: the run list showed a publish step that had failed and a
release that was public anyway, and explaining it took two hours of reading run listings. A gap in the
run list reads as a sweeper, and a sweeper reads as a mystery.

## What a hand-publish is

Any publish of a release by something other than the lane that built it — a person with a token, a
script, another workflow. It is not a category of release; it is a fact about one publish, and it can
happen to any family.

## When it is allowed

Only when both of these hold:

- **the identity checks have already passed on exactly those bytes and named them** — the tag, the
  commit, the asset, and the build identity inside it;
- **the reason the guard refused is the object's provenance shape** — an object older than the run that
  would fill it, or two legs cut from two commits under one tag — and not an unverified artifact.

A shortcut past an unverified artifact is not an override. It is the defect the guard exists to stop,
and the second condition is the whole difference between the two.

## What the release must carry

A line in the body, in these words, so the next person reading the run list finds a release that
explains itself:

```
Published by hand at <ISO time>: the provenance guard refused this object for <reason>; the identity
checks had passed on <what they named>; authorised by <who>.
```

`<reason>` is the guard's own sentence, not a summary of it. `<what they named>` is the tag, the commit
and the asset the checks read. `<who>` is the person or lane that authorised it, by name.

## What enforces it

`tools/release/hand-publish-is-recorded.sh <tag>` reads the release and the run its body names. If the
release went public **after** that run had ended — with 120 seconds of grace for API lag — then no step
of that run published it, and the body must carry the line; the refusal names the release and prints
the sentence to add. A release whose body names no run is could-not-run, never a pass: a release that
cannot say which run built it cannot say whether a hand published it either.

The question is asked about the two timestamps rather than the step names, because step names vary by
family and reading them is how a check becomes a guess. `tools/release/only-the-gate-publishes.sh`
supplies the other half — which workflows can make a release public at all — so a release published
outside its lane can be told from one published inside it.

## What this does not do

It does not judge whether the override was right. That judgement belongs to the person who makes it,
and the release body is where they make it in writing. The check enforces the record, not the decision.
