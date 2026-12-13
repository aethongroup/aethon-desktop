# aethon-desktop
Desktop apps for Sentrix and AETHON (Windows, macOS, Linux). Unsigned builds.

## Before you change anything

    bash tools/ci/setup-clone.sh

Once per clone. It installs the two hooks this repository relies on: the **pre-commit** hook re-stamps a
web tree in the commit that moves its bytes, and the **pre-push** hook runs the cheap consistency gates.
Without them the same checks still run, but on the push - so the red lands on main where another lane has
to read it. It also says whether this clone can run hooks at all: a sandbox that runs git with
`core.hooksPath=/dev/null` gets exit 3 and the two commands to run by hand instead. `--check` reports
without changing anything.

**Reading a release?** Use the generated document (`https://datum-dl.pages.dev/versions.json`, whose own
`staleAfter` is the deadline) or the route's answer (`/version/<product>/<os>`). If you genuinely have to
call the releases API, go through `tools/release/gh-budget.mjs`: a release read outside it is a bug,
because every token holder here shares one five-thousand-an-hour budget and the router loses that race
silently, then serves last-good answers that look exactly like correct ones.

## LUCID: which surface is on which number

Updated 2026-12-09. **This repository is the only LUCID source.** `aethongroup/lucid` was a second copy
of the same three trees and it drifted 60 builds behind the deploy tree (v804 against v864) while looking
like a source: it is archived, and nothing should be added there. Everything below is read from this tree.

| Surface | Version | Served from |
| --- | --- | --- |
| Web, lucid-aethon.pages.dev | build `v865` | Cloudflare Pages project `lucid-aethon`, deployed from `lucid-web` by `.github/workflows/lucid-web-deploy.yml`, which then compares the live bytes with the tree it just deployed |
| Windows and Linux | 1.9.47 (draft) | release `lucid-desktop-v1.9.47`, `/dl/windows`, `/dl/linux` |
| macOS | see `lucid-mac-*` | `/dl/mac`, `/dl/mac-intel` |
| Android | 1.9.90 (draft) | release `lucid-android-v1.9.90`, built from `lucide-payload-v865`; it stays a draft until `lucid-control-gate.yml` passes on it, which is the only step that publishes an Android release |
| Payload | `lucide-payload-v865` | the web tree this Android build was cut from |

A draft is not a failure here: the Android chain deliberately leaves the release a draft so the download
worker cannot serve a build whose control gate has not run. A draft that never leaves draft is a gate
that never passed, and the run that says why is the gate's own.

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

Measured, headless Chrome at 412x915 DPR 2.625 with an Android 14 WebView user agent, file://:
the app's own report (data-lucid-ready, logged on a device as `appup nav=`) at 774ms on 6x CPU and
3311ms on 20x CPU + slow 3G; the cover came down 253ms and 264ms after that report.

The paint entries in that same run (first-paint 232ms, first-contentful-paint 260ms) are NOT the app:
the opening overlay's own fill satisfies first-contentful-paint, so an fcp number is the splash
painting itself. Numbers quoted here as "first paint" before 1.9.29 were that - the splash, half a
second before the app existed - and they should not be read as launch times.

---

**DATUM site:** https://datumhq.pages.dev/ — products, release downloads and install links: https://datumhq.pages.dev/install/
