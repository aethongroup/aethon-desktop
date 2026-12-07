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
2. **The ceiling is 2.5 s.** A CSS animation on the compositor - not a `setTimeout` - fades the overlay
   out at 2.5 s and leaves it hidden and non-interactive, so a page that never paints cannot hold the
   mark forever. A JS timer is not enough: on the emulator the main thread was blocked for five seconds
   during the shell load (run 47731923008), and a timer that cannot run cannot be a ceiling.
3. **The app's chrome is on the screen by 1.15 s.** The mark's own motion settles by 0.5 s and is still
   by 1.15 s; what the person must be looking at after that is the app, not a dark window.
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
