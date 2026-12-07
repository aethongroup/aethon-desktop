# Releases

## A staged version is cut in the same run, or the bump is reverted

A version number that exists in `package.json` and nowhere in the release list is worse than an old
one: it tells the next reader the work shipped. So when a version is bumped, that run either cuts the
release or puts the number back.

PRISM, 2026-12-07: `prism/desk-src/package.json` said 1.0.63 while the newest desktop release was
1.0.62 (Windows/Linux) and 1.0.61 (macOS). Nothing was broken - the desktop pulls its web from the
payload at build time, so a web change does not need a desktop rebuild - but the staged number sat in
the tree for hours and the download page is a promise. It was cut the same morning.

## Platform version streams are separate on purpose, and that is not drift

- Android: `versionName` goes up with every APK published (1.0.70 ... 1.0.80 in one night of
  opening-screen work).
- Desktop and macOS: the version is the shell's `package.json`, and it only moves when the shell changes.
  The web reaches it through the payload at build time.

So the two numbers are not expected to match. What is not allowed is a staged number with no release
behind it, and a platform that simply stops being built while the others move on.

## What a cut needs

Each product's workflows are parameterised: `payload_tag`, `tag`, `version` (and `publish` where the
workflow has it). No payload numbers live in a workflow file; every hash a build trusts comes from the
payload's own manifest at run time.
