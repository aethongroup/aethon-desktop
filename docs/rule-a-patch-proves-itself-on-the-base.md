# A patch proves itself on the base, not in the tree it was cut in

Written 2026-12-28, after a patch arrived whose two file headers said `almahy-android-src` and whose lane had reported it
"dry-runs clean against the origin/main blobs". That was true in the lane's own tree, where the directory is spelled the way
the lane spells it. It could not apply to any other clone: the directory in this repository is `almahdy-android-src`, and
`git apply --check` refused it here at the first file.

The lesson is one step on from "a patch must be cut against a commit that is in main". That rule asks whether the base
exists. This one asks whether the patch, as written, lands on it:

    git -C <clean clone of the base> apply --check <patch>

against a fresh clone of the base commit, not against the working directory the patch was written in. A working directory
carries the author's spelling, their untracked files, their line endings, and any local fix they made while cutting. Passing
there proves the author's tree is self-consistent, which nobody doubted.

Two smaller things that follow, both learned the same evening:

- When a patch does not apply because of a spelling, say so in the commit that lands the correction, and land the
  correction. The record then carries the fact that the patch as authored could not apply to any tree; a re-cut erases it,
  and the next lane makes the same mistake with nothing to read.
- A lane that reports a dry run should say which tree it ran it in. "Dry-runs clean" without a tree is a claim about the
  author's machine.
