# The engine floor

**What this file is for:** the oldest rendering engine any shipped surface has to work on, written down
once so a gate can read it instead of inferring it from a stylesheet after something breaks.

## The floor

| surface kind | engine | how it is established |
| --- | --- | --- |
| a page inside an Android app | the device's WebView, which is whatever the phone has | measured, not assumed: see below |
| a website | the visitor's browser | not covered here; a site's floor is a product decision |

The Android floor is **Chrome 86 or older**. It is not a guess: on 2026-12-14 the FERRY device gate
measured the search ring at 2x2 px while the same tree on a desktop Chrome measured 248x248, and the
only difference was `inset: 0`, which Chrome has had since 87. An engine that ignores `inset` is older
than 87.

The exact version is not recorded yet. It is measured on every run from now on: `ev/webview.txt` in
the gate's artifacts holds the device's WebView package and version. The first run that carries it
turns "86 or older" into a number, and this table gets the number.

## How a gate reads it

1. Read `engine-floor.json` beside this file. `max_chrome` is the newest version a shipped Android
   surface must not exceed; `properties` maps each CSS feature to the Chrome version that introduced
   it, so a check can ask "is this property newer than the floor".
2. A surface that ships inside an APK may not use a property whose `since` is greater than
   `max_chrome`. A website may, and that is the product's call.
3. When a frame and a render disagree, read the engine version before the stylesheet. On 2026-12-14
   the same page laid out on a laptop and collapsed on the device, and nothing in the evidence said
   which WebView the device had.

## What is known to be past the floor

Measured on the FERRY gate device (API 30 emulator), 14 Dec 2026:

- `inset` (87) is ignored. An absolutely positioned empty box with only `inset: 0` sizes to nothing,
  so it renders as a 2x2 px dot with a border. The longhands `top/right/bottom/left` do the same job in
  every engine and are what the page uses now.

Not yet measured, only inferred from the same engine being older than 87: `aspect-ratio` (88),
`:is()/:where()` (88), logical properties (87 for the `inset-inline` family). `flex gap` (84) and
`min()/max()/clamp()` (79) are old enough that this engine has them.

## A red that was on the wrong basis

Run 49541599790 failed alhayat for the logical family, and it was wrong to. The checker counted
`margin-inline-start` (Chrome 69) with the `margin-inline` shorthand (87). The 14 Dec measurement
above settles which is which: the gate device answers `CSS.supports('margin-inline-start')` true on an
engine where `inset` is false. The family is now two entries in the floor, the longhands at 69 and the
shorthands at 87, and the physical rewrites that red caused were reverted. Read that run as a gate
that was right to run and wrong about the property, not as a page that was broken.

## What is left, in the order it gets done

The first pass took 26 property/file pairs to 16 (`python3 tools/release/engine-floor-check.py`).
What remains is not mechanical, which is why it stopped there:

1. **Direction-aware logical properties** - `inset-inline-start/end`, `margin-inline-start/end`,
   `padding-inline-*`, `border-inline-*`, 26 declarations in eon.css, alhayat's app.html, sentrix's
   index.html, ferry's homes.css and doc.css. A blind `left`/`right` fallback breaks the Arabic
   layouts, which are the ones a person would notice first. Each needs an `[dir="rtl"]` override
   beside the declaration, so it can be audited file by file.
2. **color-mix**, 13 in eon.css. The mixes are of variables (`color-mix(in srgb, var(--c1) 22%,
   transparent)`), so a literal freezes a themed colour and looks right in one theme and wrong in the
   other. It needs a token per theme.
3. **`:has()`**, 11 in eon.css - a selector rewrite, not a property swap. It has three shapes only
   (`.tg:has(.sw)`, `.dacc:has(.datum-account-btn.compact)`, and `.pg:has(.composer)` with its
   sibling and descendant forms), so a small class-setting shim is the obvious route. It is not done
   because it cannot be proved where it was measured: on 15 Dec the signed-out page renders one `.pg`
   and one `.dacc` and no `.composer`, `.tg`, `.sw` or `.chat` at all, so every one of the five
   selectors matches zero elements. Rewriting them and "proving" it against a fixture would prove the
   fixture. It needs a state with a composer open and a switch on screen, and that state needs the app's
   own backend.
4. **The last `aspect-ratio`**, `.scan-box video` in ferry.css - it needs a wrapper to keep its square
   on an engine without the property.

`tools/release/engine-floor-check.py --fail` gets wired into the gate in the same commit that clears
the last of them, so the check goes from absent to green rather than from red to red.
