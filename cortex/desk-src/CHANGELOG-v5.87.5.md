# v5.87.5 (desktop): the number follows the Android line

## What changed
Nothing in the desktop app. There is no desktop content change in this release.

5.87.5 exists so that the desktop and Android carry one number, as they have since 5.87.4. The Android
side needed the move: 5.87.4 was built twice, and the two APKs carry different build ids under one version
name - the published one carries `vd19f94d`, the re-cut carries `v86bb507`, which is what the site serves
now. A number that names two binaries cannot be updated against.

## What is not in this build, said plainly
No desktop package has been cut from this number. The 5.87.4 desktop packages remain drafts until the
packaging defect is proven fixed in a published build: EON, Nur, ORION and Al-Hayat all shipped packages
without `splash.html`, and the shell now carries it, but no published package has yet been shown to contain
it.
