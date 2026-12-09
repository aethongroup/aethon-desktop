# Sweeping for the old product name

Two searches were run on this repository in one day and both reported clean on a
tree that was not. What each one cost is worth more than the method.

## The name is written three ways before you even start

- Latin: `Sentrix` in prose, `SENTRIX` in variable and environment names
  (`SENTRIX_ALLOW_PRIVATE` is the name the engine reads; leave it).
- Arabic, as characters: the same name has at least four transliterations in this
  repository - سنتريكس, سينتركس, سينتريكس, سنتركس. A sweep written against one of
  them found one and reported the tree clean.
- Arabic, as escapes: much of the shipped Worker writes Arabic as `\uXXXX`, so a
  search for the Arabic characters finds nothing in files that contain the name.

## What that cost

1. A sweep for the Arabic characters alone missed the whole of `ident-console/src/`
   because every Arabic string there is escaped. Two user-visible strings on the
   download page and two error messages survived the rename because of it.
2. A sweep that added the escaped form but kept one transliteration then missed
   `sentrix-desk-src/CHANGELOG.md`, which is the file the app shows under "What's
   new" and the file release notes come from.

## What the sweep must do

- Match every transliteration, in both scripts, and the `\uXXXX` form of each,
  case-insensitively on the hex digits.
- Run over every tree, not the one that serves the page today.
- Report counts per file, and report zero explicitly, so "clean" is a measurement
  rather than the absence of output.

A rename sweep has to cover every transliteration of the name, in both scripts and
in escaped form, or it reports clean on a tree that is not.
