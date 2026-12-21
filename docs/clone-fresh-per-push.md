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

## No force-push to main, by anyone, ever

On 2026-12-20 main was rewritten between 23:17 and 23:29 and four commits pushed earlier that night were
simply absent afterwards - the API answered 422 for all four. Nothing failed. The rewrite was noticed only
because a check kept printing a message one of those commits had already changed. The commit that replaced
the tip (`faf851c`, authored as ORION) had as its parent a commit from 22:21, an hour before the work it
replaced, which is what a rewrite looks like from the outside.

The rules, in the form a lane can check itself against:

1. **No force-push to main. Ever.** Not `--force`, not `--force-with-lease`, not a `git reset --hard` on a
   main checkout followed by a push. If a lane believes main needs rewriting, it does not: it rebases on
   its own branch and pushes that, or it reports the problem.
2. **A lane that needs to rebase does it on its own branch.** A rebase of main is a rewrite of everybody
   else's work, whoever is standing nearest at the time.
3. **A refused push is information, not an obstacle.** A non-fast-forward rejection means someone else's
   commit is already there. Fetch, look at what it is, and work on top of it. Never resolve a refusal by
   making your tree the truth.
4. **`.github/workflows/main-rewrite-guard.yml` fails within a minute of any rewrite**, naming both SHAs
   and the actor. If that run is red, the recovery is to restore the missing commits - not to push again
   over them.
