# What is deliberately public from this repository, and what is not

This repository is public, so read access is the whole internet. That has two consequences nobody chose
explicitly and everybody needs to know before adding a workflow: **an artifact uploaded here can be downloaded by
anyone** (GitHub's artifact REST docs: "anyone with read access to the repository can use this endpoint", and the
endpoint works without authentication for public resources), and **a workflow log here is a public page**.

Six workflows check the private `aethongroup/overdrive` tree out with a stored read token and build it here, because
this repository's minutes are free and the private ones are metered. That pattern is deliberate and stays. What
follows from it is the line.

## Deliberately public

- **The built products, as releases.** APKs, installers, `.deb`, `.dmg`, payloads and their `.sha256` files. These
  are what the product is distributed as; publishing them is the point.
- **The sha of the commit a run built.** An identifier, so a run can be traced. A sha names what was built without
  describing it.
- **Pass/fail verdicts and the numbers behind them** - sizes, digests, counts, timings, the names of frames a
  capture produced. A green run has to be able to say what it measured.
- **The signing certificate's fingerprint.** It is on every installed copy already; publishing it lets a person
  check that an APK is ours.

## Deliberately not public

- **The private repository's commit subjects and dates.** A log line like `source commit <sha> <date> <subject>`
  publishes the private history one line at a time. The sha stays; the description does not.
- **Test and debug APKs of unreleased products.** A 55 MB `stash-test-apk` is a working build of something nobody
  has shipped.
- **Emulator and device evidence for unreleased products.** Screenshots and photographs of a product that is not
  out yet are the thing a competitor would most like to have, and they are the artifact nobody reads twice.
- **Anything carrying a secret**: a keystore, a `.env`, a config with a key, a token. No artifact may contain one,
  and no upload path may point at one.

## The rule for a new workflow here

Ask what it uploads and what it prints. If the answer is a shipped product, a sha, a digest or a verdict, it
belongs. If it is source, a commit message, a debug build or a picture of an unshipped screen, it does not: keep the
bytes on the runner, print the names and sizes, and if the evidence genuinely has to be kept, write it to the
private repository through a write token - which no workflow here holds today.

**For a screenshot, the test is one question: does this frame show something that is already public?** The public
site carries Sentrix, PRISM, LUCID and EON. A picture of one of those apps running is a picture of something anyone
can already see, so uploading it costs nothing and the evidence is worth having. A picture of anything else is a
picture of something we have not shown, and it does not go in an artifact.

**One standing exception, and it is not about being shipped: Al-Hayat.** Al-Hayat is a client's yard app - the
Sheikh's business - not our product. A device screenshot of it is a picture of somebody else's inventory, prices and
names, and whether that business is public is not our call to make. Its frames are never published from here, in an
artifact or in a release, whatever the product's status. If a gate needs to prove what it saw, it prints the frame
names and its own verdict, which is what `alhayat-android-device.yml` now does.

Applied on 2026-12-10: kept `lucid-control-evidence-*`, `lucid-panel-360` (LUCID is public, and the control evidence
is what a reviewer wants when a panel row argues with itself) and `play-protect-screens` (a picture of our own signed
APK being scanned, and the evidence if it ever goes wrong). Stripped `alhayat-android-device-evidence` and
`nur-android-device-evidence`.

## What was removed on 2026-12-10, and why

- `stash-test-apk` (55 MB) and `stash-emulator-evidence` (75 MB): test build and photographs of an unshipped
  product, uploaded from a public repository.
- `redline-android-<capture>-frames`: frames of an unshipped product, and the capture now prints each frame's name
  and size instead.
- `source commit <sha> <date> <subject>`: reduced to the sha.
- `alhayat-android-device-evidence`: a client's yard app on a device. The one upload here that was never ours to
  publish, so it goes first and hardest; the workflow now prints each frame's name and size instead.
- `nur-android-device-evidence`: frames of a product that is not on the public site, and its recitation library is
  the part worth keeping quiet until it launches. Names and sizes printed instead.
- `cross-repo-checkout-probe.yml`: deleted. It took an arbitrary repository and an arbitrary secret name as a token.
  It proved the pattern, six workflows now use it, and a general capability nobody needs is one that eventually
  gets used by somebody who did not think about it.

Artifacts already published before that date keep their retention; nothing was deleted from history, because
deleting a run's artifacts is a separate decision with its own evidence to keep.
