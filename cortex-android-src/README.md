# CORTEX for Android

## The web layer is whatever is live at build time

`cortex-android-build.yml` does not package a web tree from this repository. It
runs `tools/live-web-guard.sh cortex 577`, then `tools/pull-live-web.sh "$SITE"`
into `/tmp/live-cortex`, and copies that into the APK's assets. The live site is
`https://omniverse-6av.pages.dev`.

**This build is not reproducible, deliberately, as of 2026-12-07.** The same
versionCode can produce different bytes on two different days, because the web
layer comes from a deployment rather than from a commit. That is fine while it
is known: it is how a fix reaches his phone without a second release pipeline.
It becomes a trap the moment two builds of the same version are compared and
nobody can explain why they differ.

Two consequences worth remembering:

- A change to the splash, the shell or any web asset does not reach the APK by
  editing a tree here. It reaches the APK by landing on the live deployment and
  then building. Editing `cortex/desk-src/` fixes the Windows shell, not the
  phone.
- The guard pins a version marker (`live-web-guard.sh cortex 577`), which is a
  check that the deployment is the one we expect, not a pin of its bytes.

After the CSP work: pin the web layer into the APK (fetch once, commit the
result or record its digest), so a build can be reproduced from a commit.
