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
