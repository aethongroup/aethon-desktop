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
