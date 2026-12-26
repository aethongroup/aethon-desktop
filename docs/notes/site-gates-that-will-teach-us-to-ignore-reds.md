# Two site gates that are not cycles, and what they will do to a build

Written 2026-12-27, from main's sweep after the LUCID windows leg was found gating a cut on the live site. Neither
of these is a cycle - no site deploy waits on the artifact they gate - so neither was cut. Both stay, and both are
recorded here so the reds they produce are read as what they are.

## cortex-android-build.yml, "The web layer in this APK is today's live site"

It fails whenever the site has moved since the APK it is building was packed, so it will go red on every CORTEX APK
cut that follows a deploy by minutes - and a red that arrives for a reason nobody can act on is a red the fleet
learns to skip, which is worse than not having the gate. What it is really asking is the apk-behind question, and
that question already has a home that asks it after the fact and names the product: apk-behind-site.yml. Tomorrow's
question is whether this gate should become a report beside the build rather than a verdict on it.

## tools/release/desk-tree-matches-site.sh, called by cortex-desk-578/579/581

It fails a desk cut when the vendored tree's recorded site build is not the build the site serves, and its own words
say why: a package built from that copy "would carry a tree that is not what the site is - under the same version
number as the legs that are current". That is a real staleness gate and it is right to exist; it will block a desk
cut until the vendored copy is synced with `node tools/release/desk-copy.mjs . --sync`. The cost is a cut that stops
for a reason that is fixed by one command, which is the good kind of stop - but it is a stop, and the reader should
meet it knowing that.
