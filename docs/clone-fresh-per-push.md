# Pushing to this repository: clone fresh, keep your work outside it

Three lanes push to this repository and it moves faster than any one clone can rebase. On
2026-12-20 a long-lived clone here started refusing work with

    error: inflate: data stream error (unknown compression method)
    error: unable to unpack <sha> header
    fatal: <sha> is not a valid object
    fatal: your current branch appears to be broken

That is a corrupted pack, not a merge conflict. Retrying the push and rebasing onto a newer
`main` made it worse, and after a few rounds `git fetch` itself failed and the checkout could
no longer say what it held. Nothing was lost - the edits lived outside the clone - but the
afternoon went into the clone instead of the work.

## What to do instead

1. Keep the files you are editing in a directory outside the repository, and copy them in.
   That directory is the source of truth; the clone is disposable.
2. Clone fresh for the push, with only the directories you touch:

       git clone --depth 1 --filter=blob:none --sparse \
         https://github.com/aethongroup/aethon-desktop.git desk-push
       cd desk-push && git sparse-checkout set almahdy-android-src docs

   Measured 2026-12-20: 16 seconds, against 110+ seconds for a full checkout that timed out
   mid-checkout and left a working tree full of deleted files.
3. Copy the files in and compare the bytes, not the filenames:

       sha256sum <file> <saved-copy>

   A copy that silently came from a stale directory is the failure this catches.
4. Commit, then push in a short retry loop - another lane will land first, and a rejected push
   is normal here rather than a fault:

       for i in 1 2 3; do git push origin HEAD:main && break; sleep 3; done

5. Delete the clone. Do not reuse it for the next push, and do not rebase a long-lived clone
   of this repository: that is the operation that produced the corruption above.

## Why not just pull

Because the failure is in the object store, not in the history. A `pull` on a clone whose pack
is damaged cannot repair it - it fetches into the same store and fails the same way. A fresh
clone starts from packs GitHub built, which is the only version of this repository known to be
intact.

## A commit is on main when the API says so, and a push reports its own failure

**A commit that is not on main is not a rewrite. Ask the API, never the clone.** `git log --oneline -1`
prints your local HEAD, which is a statement about your machine, not about the server, and a clone with
corrupt objects makes that statement wrong while looking exactly like a right one.

**A push that fails must print its failure, in its own line, next to the gate's result.** On 2026-12-20 the
gate's RESULT line was kept and the push's refusal was thrown away, so four failed pushes read as four
landed commits for half an hour. Same defect as a row that says "no window" while the frame shows a window:
the report was narrower than the event.

**Never filter the output of the command that performs the action.** Grep the output of the command that
measures; keep the tail of the command that acts.

What that night actually was, since this file first carried the wrong account of it: four commits pushed
between 23:00 and 23:17 were missing from main by 23:30, and the first explanation here was that a lane had
force-pushed. It had not. `tools/release/push-with-retry.sh` has no force and no reset,
`tools/ci/commit-record.sh` has no force, and the pointer job that pushed the commit in question logged
"pushed on attempt 1", a fast-forward. The commits had never arrived.

`tools/ci/push.sh` now ends by asking the API for the SHA it just pushed, and fails if the answer is not
200. Without a token it says COULD-NOT-RUN in its own words rather than passing quietly.

## No force-push to main, by anyone, ever

1. **No force-push to main. Ever.** Not `--force`, not `--force-with-lease`, not a `git reset --hard` on a
   main checkout followed by a push. A lane that believes main needs rewriting rebases on its own branch
   and pushes that, or it reports the problem.
2. **A lane that needs to rebase does it on its own branch.** A rebase of main is a rewrite of everybody
   else's work.
3. **A refused push is information, not an obstacle.** Fetch, look at what is already there, work on top of
   it. Never resolve a refusal by making your tree the truth.
4. **`.github/workflows/main-rewrite-guard.yml` fails within a minute of a real rewrite**, naming both SHAs
   and the actor. It has never fired for a real one; if it goes red, first check whether the before-commit
   exists at all, because a push that never arrived looks similar from a distance and is a different fault.
