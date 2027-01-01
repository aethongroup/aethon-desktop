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

## A diffstat that shows deletions you did not write is a revert, not a change

Written 2027-01-01, after this repository nearly lost three landings in one patch. A lane's working copy of
`tools/release/derive-downloads.mjs` was behind main. It made its edits in that copy, copied the file forward, and the patch
that came out read 41 insertions and 49 deletions. The 49 deletions were c375530's "a platform the product never published
is not retired" guard, the win-rule relocation out of the rename loop, and the OS_ALIASES target-platform filter. The lane
had touched none of them. The patch applied cleanly and would have reverted all three.

The rule, before any landing:

1. Fetch `origin/main` and edit **that** copy. A copy that is behind main is a copy that deletes whatever landed on top of
   it, and it does so without a conflict, because the edits do not overlap.
2. Read the diffstat before the diff. Insertions you recognise are yours; deletions you did not write are somebody else's
   landing and your patch is a revert of it. Re-cut on the fetched file rather than landing it.
3. After the landing, read the file back from the API and check that the earlier changes are still there. A local commit is
   never evidence of a landed one, and a landed one is not evidence of what it kept.

A lane that reads only its own diff never sees this: the damage is in context lines it did not look at.
