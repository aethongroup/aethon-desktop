# One version per product

Status: DECISION, settled 2026-12-11. Not implemented. Written for every lane in this repository, so that a
product's version is derived one way instead of each product inventing one.

## The decision

A product's version exists once: in `tools/release/products.json`, as a field on the product's entry. Every
platform's build reads that number and writes it into its own metadata **in the runner's working copy**. Nothing
is committed back. The tree carries no version of its own to go stale.

`versionCode` (Android) is derived from the version name and floored by `tools/published-versioncode.txt`, which
stays the only durable record of what actually shipped.

## Why, from what happened on 2026-12-11

FORGE's `forge-android-src/AndroidManifest.xml` said `versionName="1.0.8" versionCode="9"` while the desktop
package said `1.0.27` and the published APK was `1.0.13`. Three numbers for one product, none of them derived
from another. The workflow's guard - fail the build when the dispatch disagrees with the manifest - did catch
that at the moment somebody tried to build, which is better than shipping it and much worse than not having two
copies. An assertion between two copies is a detector, not a fix.

The manifest was stale because a person had to remember to change it. That is the defect: not the value, the
second place to write it.

## The rejected alternative, and why it lost

**Commit-back**: the build stamps the manifest and commits it to the branch it builds from.

It was rejected for three reasons, in order of weight.

1. It does not remove the defect. The tree's number and the release's number are still two things, now with a
   detector between them. The next person to bump one and forget the other gets the same drift.
2. It makes every release a push to main, and that push is a race that was measured losing tonight: the EON
   versionCode-floor commit was rebased onto a moved main and then rejected `! [rejected] HEAD -> main (fetch
   first)` because another lane landed a commit between the rebase and the push. The build published its APK and
   still went red.
3. A build that dies after the commit leaves a version bumped in main with nothing published to match it. That
   is a new class of drift standing in for the old one, and it is worse, because the tree would then claim a
   release that does not exist.

## The condition the held marker supplies, without which this decision is worse than the drift

A single product version is only honest if every platform either carries it or is marked as not carrying it.
A platform that silently lags turns a visible drift into an invisible lie: the Windows build says 1.13.0, the
macOS build is 1.11.8, and nothing on the page says why, so one number is now a claim about three packages that
is false for one of them. Today's drift at least shows the user which number belongs to which platform.

That condition is what `held: {version, reason}` on the feed row supplies (tools/release/held-marker.mjs,
2026-12-11). A platform left out of a release carries a marker naming the release that skipped it and the
release note's own sentence for why, on the row, in `version/<product>.json`, in `versions.json`, on the
`/latest` rule and on the page. So when `products.json` becomes the single source, the rule that goes with it
is: **a release that does not carry every platform of the product must mark the platform it left out, and the
release path must refuse to publish without that marker.** Without the marker this decision would have had to
wait; with it, a product can wear one version and still tell the truth about the platform that is behind.

## The four conditions that make it safe

The cost of generate-at-build is real: **a checkout on its own can no longer tell you what version it would
build.** These four conditions are the compensation, and they are requirements, not suggestions.

1. **A missing fact is impossible, not unlikely.** `products.json` refuses a product entry with no version, the
   same way it already refuses one with no site, tree or build id (`FAIL: products.json has no $P entry, so the
   chain does not know this product's site, tree or build id`). The refusal lives where the facts are read, so a
   product cannot be added without one.

2. **A build with no source refuses, by name.** No fallback to a number sitting in a file, no default, no
   guessing. It must be proved with a planted case: run the build with the source absent and show it refusing
   and naming what it could not read. A guard nobody has seen fire is decoration.

3. **The stamp is written to the log and to the artifact's own metadata, and read back from the artifact.** The
   APK's `aapt badging` must report the stamped version name and code; the desktop package's own metadata must
   report the stamped version. A mismatch fails the release. The published artifact naming its version is the
   whole compensation for the tree not naming it, so it is checked rather than assumed.

4. **`tools/published-versioncode.txt` stays the only durable record of what shipped**, and the floor check stays
   where it is. It is already per-package, already written from the published APK, and already the thing a build
   reads to refuse a code that would not install over the last one. Under this decision nothing else records a
   shipped version.

## What changes per platform

| platform | today | after |
|---|---|---|
| Android | `AndroidManifest.xml` carries `versionName`/`versionCode`; the dispatch must agree with it | the manifest carries no version attributes; the build writes both into the runner's copy from `products.json`, derives the code from the name, floors it against the published file, and reads the result back out of the APK's badging |
| Desktop | `forge-desk-src/package.json` carries `version`, read by electron-builder | the build writes `version` into the runner's copy of `package.json` from `products.json` and reads it back from the built package's metadata |
| Web | the build id names the bytes (`forge-v<id>`), not a product version | unchanged: a web tree is content-addressed, and its id is not a version |

The web row matters: FORGE's web build id and a product's version answer different questions. The id says "these
bytes", the version says "this release of the product". Tonight's payload was tagged `forge-payload-vab8b440` -
named by the tree - while its version was `1.0.27`. That is correct and stays.

## How it is proved before it is adopted

1. A planted missing-version case: remove the field from one product's entry in `products.json`, run that
   product's release step, show it refusing and naming the field.
2. A planted drift case: hand-edit a version attribute into a tree that should not carry one, run the build, show
   the build overwriting it and the read-back matching the source rather than the hand edit.
3. A read-back failure case: make the artifact's metadata disagree with the source and show the release step
   failing rather than publishing.

Each is a case that must go red before the shape is trusted, in the same way every rule in a gate file needs a
fixture that must fail it.

## Rollback

The decision is reversible in one direction only: a product can go back to carrying its own version by adding
the attribute back and removing its `products.json` field. That is a per-product rollback, not a fleet one, and
it reintroduces the drift for that product alone. If the shape turns out to be wrong fleet-wide, the rollback is
to restore each tree's version attributes from the last release's read-back values - which is only possible
because condition 3 made every release record its own version.

## The web label is derived from the feed, and a deploy may not assert one

Status: DECISION, settled 2026-12-23. Implemented for PRISM's web deploy; the rule is for every product.

A site deploy writes a version label into the document it serves. Until 2026-12-23 PRISM's took it from
`prism/desk-src/package.json`, which made the site a second source of truth for a fact the download feed already
owns - and it made three gates refuse each other in a circle:

- the web deploy refused because no published payload or Android release carried the new version;
- the payload refused because the site was not yet serving the tree it was packing;
- the Android build refused because it needs a payload tag first.

No order existed. 1.0.155 had landed only because one of the three was satisfied by accident.

The rule: a deploy's version label is derived from the feed for that product and platform, the deploy prints the
label it pinned and the feed row it came from, and the deploy may never assert a version of its own. Every check
that compared the tree's package number to the label compares the bytes it uploaded to the bytes the host serves
instead. A label derived from the feed is not an assertion, so it cannot be the thing a collision rule collides
on - the site's own identity is its build id and the commit it derives from.

An unreadable feed is a could-not-run, not a licence to fall back to the tree's number: a label nobody could
read is not a measured deploy. The deploy that would have pinned it stops with nothing uploaded.
