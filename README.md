# aethon-desktop
Desktop apps for Sentrix and AETHON (Windows, macOS, Linux). Unsigned builds.

## LUCID: which surface is on which number

Updated 2026-12-07. Every surface is on 1.9.23, built from one payload (lucide-payload-v73p, web
build v73n), so the number in the tree is the number the artifacts carry.

| Surface | Version | Served from |
| --- | --- | --- |
| Web, lucid-aethon.pages.dev | build `v73n` | Cloudflare Pages project `lucid-aethon`, deployed from `lucid-web` |
| Windows and Linux | 1.9.23 | release `lucid-desktop-v1.9.23`, `/dl/windows`, `/dl/linux`, `/dl/linux-deb` |
| macOS | 1.9.23 | release `lucid-mac-v1.9.23`, `/dl/mac`, `/dl/mac-intel` |
| Android | 1.9.23, versionCode 24 | release `lucid-android-v1.9.23`; `/dl/android` serves 1.9.21 until that release is published, after the cold-start gate |

The split that used to be recorded here is over. It existed because 1.9.20 and 1.9.21 changed only
Android things; 1.9.23 changes the shared opening screen, which every surface carries, so every
surface was rebuilt from the same payload in the same pass.

What 1.9.23 carries: the opening screen's fade and hide are a CSS animation on the compositor ending
in visibility:hidden, so a blocked main thread cannot leave the screen up. On Android the starting
window is the static layer-list and the activity's own window background is SplashMarkDrawable, both
at the same 0.296 box, and on Android 12+ the system splash takes its background and its animated
icon from the theme the launch activity actually applies - AppTheme.NoActionBarLaunch - rather than
from a style nothing references. `values-v31/SplashTheme` is gone for that reason.
