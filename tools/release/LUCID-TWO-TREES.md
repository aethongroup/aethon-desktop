# LUCID's web tree exists twice: which one ships, and what would stop them drifting

Written 2026-12-24, after a review found the second copy. This is the language-door defect in a new place: a
fix made in one of two copies is a fix to a copy, and only one of them is what a person's app ever sees.

## Which one ships

**aethon-desktop's `lucid-web/` is the source of truth.** `lucid-web-deploy.yml` runs

    wrangler pages deploy lucid-web --project-name=lucid-aethon

on that tree, and the live site's own `version.json` names a commit from aethon-desktop.

## Which one is the copy

`aethongroup/lucid` carries a second full `lucid-web/` (and a `lucid-android-src/`, a `lucid-desk-src/`, a
PARITY.md and its own `aethon-auth.js` and `aethon-splash.js`). It is a copy:

- **nothing deploys from it** - the repository has no workflows at all (`/contents/.github/workflows` answers 404);
- **it is stale**: its last commit is 2026-12-14, ten days before this note;
- **it has fallen behind in substance**, not just in date. Measured 2026-12-24, the two `_worker.js` files differ
  by 1439 diff lines: the desktop copy carries the datum-tr relay (the spend accounting every AI call goes
  through) and the `x-lucid-source` expose-headers fix, and the lucid copy carries neither.

## What would stop them drifting

Not a person remembering. Either:

1. **One tree.** The second copy is removed, and anything that still reads it is pointed at aethon-desktop. This
   is the answer the fleet settled on for the language packs, and it is the only one with no drift to police.
2. **A vendored copy with a step and a check.** The second copy stays, but it is *written* by a build step that
   runs after a change lands in `lucid-web/`, and a check fails when the two differ - the copy carries a header
   saying which commit it was vendored from, and the check compares that against the source tree's own bytes.

Until one of those is chosen, **change `lucid-web/` in aethon-desktop.** A change made in the lucid repository is
a change to a copy, and it will not reach the site, the app, or anyone.

## Why the note is here and not in the files yet

The in-file header was written first and taken back out the same minute: `_worker.js` is part of the web tree, and
the build id is a hash of that tree (`tools/release/build-id.py --from-tree lucid-web`), so a comment added to it
moves the id of the version being cut right now. This file is outside the tree, so it costs nothing. The header
goes into both `_worker.js` files with the next cut that moves the id anyway.
