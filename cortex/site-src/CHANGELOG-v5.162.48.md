# v5.162.48 - the fixes 5.162.47 carried, under a number nothing has released

5.162.47 never shipped. Its build was refused by the tag guard, correctly: `cortex-desktop-v5.162.47`
already pointed at `d4960ed03` from an earlier chain, and run 53296633858 was building `96033628c`. A
published tag is not moved - moving it would make every identity document in the fleet a lie - so the same
code ships under the next number, one that has never been spent.

## What is in it
The three app fixes are unchanged, and `CHANGELOG-v5.162.47.md` beside this file records them in full: the
stored desk mode that rendered nothing, the opening sentence that called a running desk dead, and the shell
marker nothing ever cleared. That text was written for these bytes.

## The chain that carries them
Four things had to be true before one press could carry four legs, and each was measured red on 2027-01-02
before it was fixed:

- The windows leg takes its web page from the payload, by name, and refuses without it. Before this, windows
  rebuilt the site from its own commit and recorded a page commit the payload never held, so the publish gate
  refused the release for a disagreement that was real.
- The reusable workflow declares the `payload` input its caller passes. An undeclared input to a reusable
  workflow is not a warning: run 53296298867 was `startup_failure` with no jobs at all.
- The expectation row says whether a row is a web payload, so the gate answers at row 1 instead of refusing a
  release for a field it could already have read.
- A proving run does not red on a tag it never creates.

## The number
`cortex/site-src/package.json` and `cortex/desk-src/package.json` move together, so the page, the payload and
the three legs name one number. The carriers - `version.json`, `PAYLOAD-STAMP.json`, `manifest-files.json`,
the build meta in `index.html` and the cache key in `sw.js` - are written by the build that has the commit,
not by hand and not by the tree that happened to edit them.
