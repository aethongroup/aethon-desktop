# aethon-desktop
Desktop apps for Sentrix and AETHON (Windows, macOS, Linux). Unsigned builds.

## LUCID: which surface is on which number

Updated 2026-12-07. LUCID is deliberately split right now, and this is the record of it so nobody
reads a drift as a mistake.

| Surface | Version | Served from |
| --- | --- | --- |
| Web, lucid-aethon.pages.dev | build `v73m` | Cloudflare Pages project `lucid-aethon`, deployed from `lucid-web` |
| Android | 1.9.21, versionCode 22 | release `lucid-android-v1.9.21`, and `/dl/android` resolves to it |
| Windows and Linux | 1.9.19 | release `lucid-desktop-v1.9.19`, `/dl/windows`, `/dl/linux`, `/dl/linux-deb` |
| macOS | 1.9.19 | release `lucid-mac-v1.9.19`, `/dl/mac`, `/dl/mac-intel` |

Why it is split: 1.9.20 and 1.9.21 changed only Android things - the launch window background in
`MainActivity` and the splash theme - so there was nothing in them for a desktop build to carry.
Rebuilding four desktop installers to move a version string would have been work without a change.

The rule that ends it: the next time anything on desktop actually changes, all five surfaces move to
one number in the same pass - web, Android, Windows, Linux, macOS - and this table is updated with
them. A split that lasts past the next desktop change is a mistake, not a policy.

Android 1.9.22 (versionCode 23) is an internal build, not a file anyone downloads. Nothing on screen
changes in it: the splash_mark drawables are the same box at the same ink, and the only edits are in
the tree - `values-v31/styles.xml` no longer holds an unreferenced `SplashTheme` (it pointed at a
`splash_icon` drawable that does not exist and broke the resource link), and instead carries a
`values-v31` variant of `AppTheme.NoActionBarLaunch` with the platform `windowSplashScreenBackground`,
so on Android 12+ the frame Android draws under the app comes from the theme the activity really
uses. Its release is a draft and `/dl/android` keeps serving 1.9.21.
