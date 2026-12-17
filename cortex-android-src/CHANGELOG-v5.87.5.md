# v5.87.5 (Android): the number moves so the two 5.87.4s can be told apart

## What changed on Android
Nothing in the app. There is no content change in this build.

The number moves because 5.87.4 was built twice and both binaries carry it. The published
`cortex-android-v5.87.4` (8,665,314 bytes, built from 849e19b) carries build `vd19f94d`. A later re-cut of
the same tree number, from 5c36b3b85, produced an APK carrying `v86bb507` - the build the site now serves -
under the same version name. Two different binaries, one number, and the download still serves the older
one. The tree's rule is that the Android number follows the desktop line, so both move to 5.87.5 rather
than letting either drift.

## What is not in this build, said plainly
The four device-gate findings from 2026-12-14 are not fixed here. The camera and microphone rows rendering
as CANNOT TELL with a way to grant them is in this build, and was seen on the glass. The setup screen still
names neither "restricted settings" nor "Notification access", the composer is still not lifted above the
keyboard at 360 wide, and the home dock still covers the settings page's lower rows. Those are open.

The gate has not been run green on this number. Until it is, nothing from this line publishes.
