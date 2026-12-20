# AETHON opening screens - the numbers and the rule

Every AETHON program opens with exactly one screen between the launcher and the app. The mark and its
motion are each program's own. The numbers below are not, and neither is the rule about when the screen
goes away.

## The fill

Each program's own fill, taken from its manifest `background_color` and `theme-color`, never sampled
from a screenshot: a JPEG frame reads one step off in each channel, and that is how a wrong fill got
into an earlier package.

    PRISM       #07040A
    LUCID       #06070D
    (each program states its own)

## A colour is read from the source, never sampled

The rule above is about the fill; it holds for the marks too, and for the same reason. FORGE's lime is
`#A3E635` - `rgb(163,230,53)` - in `forge-desk-src/app/index.html` and in its svg. A screenshot of the
same lime reads `#90D830`, `rgb(144,216,48)`: one step off in each channel, which is what chroma
subsampling does to a saturated green, not a second brand colour.

On 2026-12-20 a lane reported the sampled number as FORGE's lime. Correcting the tree to it would have
replaced the brand with a reading of the brand, and nothing in the tree would have disagreed - which is
the same shape as a translation that reads as finished: it looks like the right answer and it came from
the wrong place. A hex is a claim about bytes, and only the source carries it.

## The mark

The mark sits in a **square box of 0.296 of the screen's short side**, with the bitmap **contained**
inside that box - scaled to fit, never stretched to it.

    short side 360 dp -> box 107 dp
    short side 390 dp -> box 115 dp
    short side 411 dp -> box 122 dp

- `res/drawable-*dpi/splash_mark.png` is that square canvas at each of mdpi, hdpi, xhdpi, xxhdpi and
  xxxhdpi, transparent outside the mark.
- `res/drawable-*dpi/splash_icon.png` is the 288 dp canvas Android 12+ wants, with the same mark at the
  same size on it.
- Source: `prism-mark.png`, 512x512 (ink 512x496). The Android 12+ slot needs about 460 px of ink at
  4x, so the multiplier is **0.9x at 4x** - no upscaling anywhere, and the source is never downsized to
  save bytes.

## The rule: the overlay hides when the app paints

This is the revised rule, and it replaces "gone by 1.15 s".

1. **The overlay hides when the app reports its first paint**, not on a timer. Each program calls
   `PRISMOpen.ready()` (or its own equivalent) from two `requestAnimationFrame` callbacks after the
   document is parsed: the first runs before the next paint, the second after it, so by then the app's
   own chrome has been on the screen at least once.
2. **The ceiling is 2.5 s, measured from the app's own first paint**, not from the overlay starting.
   The mark stays until the app paints: on a cold first launch that is 3.5 s, and the mark is what tells
   the person the app is coming, while a blank fill tells them it is broken. A ceiling measured from the
   overlay's start did exactly that - on PRISM 1.0.79's cold launch the app painted 3.5 s in, the 2.5 s
   ceiling took the mark away first, and left about a second of fill with nothing on it (run 47744691256).
   **The absolute backstop is 8 s from the overlay starting**: a page that never paints has no first
   paint to measure from, and the backstop is the last resort that keeps a stuck page from holding a mark
   forever. It is not pacing.
2b. **The mark does not flash.** If the app paints sooner than 650 ms, the mark is held to the floor.
   And past 1.15 s the mark is already still, so a mark that waits looks patient rather than stuck.
   Two mechanisms carry the backstop, and neither is claimed to be a guarantee: a CSS animation on the
   overlay and a JS timeout, whichever gets there. **We have not demonstrated that a
   CSS animation advances while the main thread is blocked** - ORION tested it and found that in its
   browser a frozen thread froze opacity-only keyframes too, and that a read-back after a freeze is
   consistent with the overlay having been finished by the app-up path before the freeze. So the CSS
   animation is decoration and a best effort, not immunity. A blocked main thread is an app fault, not
   an overlay fault: the overlay cannot be punctual while the thread it lives on is not.
3. **The app's chrome is on the screen when the mark goes.** The mark's own motion settles by 0.5 s and
   is still by 1.15 s; what the person must be looking at when the mark leaves is the app, not a dark
   window. The gate checks the first capture without the mark, not a fixed early time - a slow but
   correct app must not fail a deadline it cannot influence.
4. The motion moves the mark. **Opacity belongs to the fade and has one owner.** A per-frame inline
   opacity on the same element a keyframe animates is two owners for one property, and which one wins
   is then the cascade's business rather than the design's.

### Why it changed

The old rule optimised for the splash being short. It produced this, measured on PRISM 1.0.74 (run
47736812321, one capture per launch, anchored to Android's own `Displayed <pkg>/<activity>` line):

    opening screen present   39,890 bright px in the box, 98.0% of the frame at the fill luma
    opening screen absent     0 bright px, 100.0% of the frame at the fill luma, at 1193 ms
    editor chrome             absent in both

So the splash was gone on time and the editor was not painted: the person was looking at a dark window.
Nobody has ever complained about seeing a logo for another second; everybody notices a black screen.
Absence of the splash is not presence of the app.

## Android's two launch paths, and the one thing that cannot work

- **Android 12+** draws its own splash from the theme's `windowSplashScreen*` items. They must sit
  under the theme the manifest actually applies to the launch activity, not under a theme nobody
  references: a package shipped `SplashTheme` with the items and no manifest naming it, so on 12+ they
  did nothing and the old splash stayed.
- **Below Android 12** the system builds the starting window from the theme's `windowBackground` **in
  its own process, with its own class loader**. A `<drawable class="...">` naming an app class therefore
  fails there: `InflateException: Class not found <pkg>.SplashMarkDrawable`, no mark drawn, and the app
  still launches - silent, with a green build (measured on API 30, run 47731923008). The starting window
  is **static XML only**: a layer-list with the fill and `splash_mark` centred at its intrinsic size.
  A class drawable that sizes the mark at draw time can only be the activity's own background, set in
  `onCreate`, where it is inflated in-process.

## The gate

PASS, FAIL, or **NOT MEASURED**. A gate that cannot obtain the evidence it exists to collect fails the
ship and says which measurement is missing - it never walks through. Four instrument faults, all found
by not believing a pass:

1. timing a SurfaceFlinger layer that never presents a frame, so every timestamp was `none` and the
   check passed on nothing;
2. a pixel check that never ran because the image library was not installed on the runner;
3. a pass with no capture placed after the deadline, so the deadline was never tested;
4. a centre-box rule that called 42,625 pixels of the editor's own UI "the mark".

The instrument that works: one capture per launch at 600/1400/1900/2400/3500 ms, anchored to the
platform's own `Displayed` line read with `logcat -v epoch`, with the opening screen identified by the
whole frame (an opaque fill plus ink in the box) and the app by its own chrome near the top and bottom.
A screencap burst cannot answer this question: it starves the renderer, and the same build read 1.4 s on
one run and 10.5 s on another purely from load.

What the pixels establish, and what they do not: they establish when the mark was on the screen and when
it was not. They do **not** establish which mechanism took it away - the CSS animation, the JS path or
the app's own ready signal - because a capture cannot attribute a cause. Any claim that the compositor
held a deadline is withdrawn until something measures the animation's own progress rather than the
screen's content.
