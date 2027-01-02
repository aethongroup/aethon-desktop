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

## A path missing from your checkout is a fact about your checkout

**A sparse checkout answers "what do I have", never "what does the tree have".** On 2027-01-01 the same
mistake was made twice in one night, by a lane that had already written it down here. First: a patch for
`stash-directions/` refused to apply because those files were not in the clone's sparse set, and the
conclusion drawn was "the folder is not on main" - it was, and the folder on main was byte-identical to the
one the patch was cut from. Second: a contents-API read answered 404 for
`stash-android-src/docs/PHASE-3-DOWNLOAD-ENGINE.md` because the request budget had run out, and the
conclusion drawn was "that patch has not landed" - it had, thirty seconds earlier, from that very patch.

Both conclusions were about the request, not about the repository, and both cost a round trip. The rule:

1. Ask about a commit, not a path. `git fetch origin` then
   `git cat-file -e origin/main:<path>` costs nothing, cannot run out, and answers about the tree the push
   will land on. If it says the path is there, read who put it there with
   `git log --oneline -1 origin/main -- <path>` - if the parent of that commit did not have the file, the
   commit that adds it is new, whoever made it.
2. A 404 from an unauthenticated request is a fact about your rate limit. A 403 is the same thing said
   louder. Neither is a finding about the tree, and neither belongs in a report as one.
3. Before concluding a patch is needed, run `git apply --check` on a checkout of the head you are cutting
   against, with every path the patch touches inside the sparse set. A missing path fails the check with
   "No such file or directory", which reads exactly like a conflict and is not one.

The cost of getting this wrong is not a wasted command. It is a lane reporting that work is missing when it
is present, or re-cutting a patch that already landed - and a second version of one idea is worse than a
missing patch, because the next reader has to work out which one is real.

## A patch that changes a pack carries the pack's re-stamp in the same commit

The locale packs beside `stash-android-src/app/assets/locales/` each carry a provenance record of their own
bytes, and the build's premises check it before anything compiles: a record that describes bytes its pack no
longer has is refused, not summed. On 2027-01-01 a re-cut patch added keys to `ar.properties` and failed its
premises with `ar (record describes sha 704bb8eca6ac, pack is 27872438c36e)` - the code was fine, the record
was stale, and the build never got as far as the tests.

So: any patch that touches a `.properties` pack runs the repository's own writer in the same commit, never a
hand-edited record:

    python3 tools/i18n/pack-provenance.py --root . --packs stash-android-src/app/assets/locales \
      --en en.properties --write

and any patch that adds a key also needs its `keyset_drift` entry in
`tools/release/i18n-key-parity-stash.json`, inserted textually - the parity check reads 97 packs, not two, and
a key that lands in English and Arabic only is drift that has to be counted rather than left to be discovered.

## The clean sequence for cutting a patch, in the order that stops all three of the above

Three rounds on 2027-01-01 went into patches that did not apply, or applied onto a tree that was not the tree.
The sequence that avoids all of it, in order:

1. `git fetch origin` and **write down the head you are cutting against**: `git rev-parse origin/main`. Quote it
   in the commit message and in the message that carries the patch. A patch cut against a base you fetched
   earlier is a patch against a tree that no longer exists.
2. Branch from that head, and set the sparse paths **before applying anything**, including paths the patch
   *adds*: `git sparse-checkout add <dir>` for every directory the patch touches. A path outside the set fails
   the apply with "No such file or directory", which is indistinguishable from a conflict until you look.
3. Apply the prerequisites first, then the patch, with `--reject` so a partial failure names its hunks instead
   of rolling everything back; confirm `find . -name '*.rej'` is empty before going on.
4. Build and test **on the rebased tree**. Tests that moved under you are the reason: the run that counts is the
   one on the tree you are shipping, not the one before the rebase.
5. `git status --short` before committing, and read every path in it. A file in that list that the patch does not
   name - especially one already on main - is a polluted tree, and cutting from it puts an unreviewed extra into
   the patch. The converse is worth as much: a path that looks unrelated may be the patch's own change, so read
   the diff before deleting it.
6. `git format-patch -1 --stdout > <patch>`, then `git apply --check <patch>` on a clean checkout of the head
   from step 1 (with the prerequisites applied, if it needs them), and quote that result.
7. Send the patch and its sha256 in the same message. A sha quoted from memory is not a sha.
