# aethon-desktop
Desktop apps for Sentrix and AETHON (Windows, macOS, Linux). Unsigned builds.

## LUCID: which surface is on which number

Updated 2026-12-07. Every surface is on 1.9.25, built from one payload (lucide-payload-v73r, web
build v73p), so the number in the tree is the number the artifacts carry.

| Surface | Version | Served from |
| --- | --- | --- |
| Web, lucid-aethon.pages.dev | build `v73p` | Cloudflare Pages project `lucid-aethon`, deployed from `lucid-web` |
| Windows and Linux | 1.9.25 | release `lucid-desktop-v1.9.25`, `/dl/windows`, `/dl/linux`, `/dl/linux-deb` |
| macOS | 1.9.25 | release `lucid-mac-v1.9.25`, `/dl/mac`, `/dl/mac-intel` |
| Android | 1.9.25, versionCode 26 | release `lucid-android-v1.9.25`; `/dl/android` serves 1.9.24 until that release is published, after the gate |

What 1.9.25 carries: the opening screen hides when LUCID's own chrome is in the frame, not on a paint
signal. Both earlier versions of that rule were wrong in the same direction - a timer, then an Element
Timing entry on `#app`, which is a paint the renderer records for a box and can record before anything
is on the screen (an Android WebView strip showed the mark leave and four empty frames follow). Now
`app.js` sets `data-lucid-ready` after it has rendered the chrome - the language, the theme, the model
chip, the composer - and the overlay hides only after the chrome has survived four presented frames
spanning 200ms. The boot renders the chrome before it reads the chat list, so ready no longer waits on
IndexedDB: 2419ms to 1018ms at 6x CPU throttle.

The mark itself is a 320px WebP data URI assigned in the statement that creates the layer. It used to
be a 96px thumbnail swapped for a 417KB file inside an `onload`, with that file preloaded in the head -
the first frames were soft and the sharp mark waited on a fetch. 320 because at 486 device px a 320 and
a 512 source are the same picture and 320 costs 12KB instead of 28KB on the path that blocks first
paint. `tools/make-open-mark.py` is the only writer of that constant, and
`tests/open-mark-embedded-regression.mjs` and `tests/lucid-open-trigger.mjs` fail the build if either
fault returns.

Measured first paint, headless Chrome at 390x844 DPR 3 with gzip on the wire: packaged www on software
raster at 20x CPU 460ms; over the wire at 20x CPU + 0.8Mbps/300ms 928ms; at 6x CPU 204ms.

