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

## The ruling, and what now holds it

**One tree: aethon-desktop's `lucid-web/` is the only source.** The second copy is not deleted - it was not
asked for, and that repository also holds `lucid-android-src`, `lucid-desk-src` and the parity notes, so it is a
repository with a dead directory in it rather than a dead repository. What holds the ruling instead:

1. **The copy says what it is.** `lucid-web/_worker.js` and `lucid-web/index.html` in `aethongroup/lucid` now
   open with a header saying they are not a source, that nothing deploys from that repository, and that the
   shipped tree is `aethon-desktop/lucid-web`.
2. **A machine notices drift.** `tools/ci/lucid-web-copy-drift.mjs` fails when any file in the copy changes,
   appears or disappears against `tools/ci/lucid-web-copy-baseline.json`, and fails when either of those two
   files stops carrying the header. It also prints how far behind the source the copy is - information, not a
   failure, because the copy is behind by design until someone vendors it or removes it. It runs with the
   hygiene checks, and its own fixture plants each case so the check is known to be able to go red.
3. **Deletion stays his choice.** Removing the directory is the outcome with no drift to police at all. It is
   offered here as a choice, not taken: say the word and it goes, and this note goes with it.

Until then, **change `lucid-web/` in aethon-desktop.** A change made in the lucid repository is a change to a
copy, and it will not reach the site, the app, or anyone.

## A cosmetic edit to a shipped file is a version change

Worth writing down where the next person will hit it: `_worker.js` is part of the web tree, and the build id is
a hash of that tree (`tools/release/build-id.py --from-tree lucid-web`). A comment added to a shipped file moves
the id of the version being cut, which detaches the payload and the legs from the site in the middle of a cut.
That is why the header went into the copy first and into this tree's `_worker.js` with the next cut that moves
the id anyway.

## Why the note is here and not in the files yet

The in-file header was written first and taken back out the same minute: `_worker.js` is part of the web tree, and
the build id is a hash of that tree (`tools/release/build-id.py --from-tree lucid-web`), so a comment added to it
moves the id of the version being cut right now. This file is outside the tree, so it costs nothing. The header
goes into both `_worker.js` files with the next cut that moves the id anyway.
