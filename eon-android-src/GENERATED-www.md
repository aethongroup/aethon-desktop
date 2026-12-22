# `www/` used to live here, and it was generated, not source

`eon-android-src/www` **has been removed from this repository**. It was a snapshot, not a tree anyone edits: `eon-android-build.yml` deletes it and
recreates it from `eon-tree/web/public` at the ref being built:

    rm -rf eon-android-src/www && mkdir -p eon-android-src/www
    cp -a eon-tree/web/public/. eon-android-src/www/

`eon-tree` is a clone of `aethongroup/eon` at that ref. So the committed copy is never what ships, and a
change made inside `www/` is gone at the next build.

It is stale by design and it is stale today: its `version.json` says `v228b68e` while the tree derives a
different id. That is why `tools/release/web-tree-stamp.mjs` names it `generated:` with this reason and
every check that reads a tree as truth skips it by name.

**What still reads it, and should not be read as truth about a current build:**

- `tools/make-open-mark.py` writes the open mark into `www/eon-open.js` - a file the next build replaces.
- `tools/release/datum-oauth-single-source.mjs` lists `www` as EON's served source for
  `https://aethon-eon.pages.dev`.
- the i18n gates (`i18n-english-words`, `i18n-generated-packs`, `i18n-locale-census`,
  `i18n-name-transliterations`, `i18n-placeholders`, `i18n-product-names`) read `www/i18n` as the
  "EON android" packs.

A committed copy of a generated thing must either not exist or be proven identical to its source. This
one was neither, so it is gone rather than labelled. The readers now resolve `aethongroup/eon` through
`tools/release/eon-tree.mjs` - `EON_TREE_DIR`, then `./eon-tree/web/public`, then a clone of the repo at
`EON_REF` (default `main`) - and a reader that cannot reach any of them says COULD-NOT-RUN naming the
repo and the ref instead of measuring a tree it did not read.

The note lives beside the directory rather than inside it because anything inside `www/` ships in the
APK.
