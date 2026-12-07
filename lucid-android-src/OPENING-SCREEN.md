# LUCID opening screen - files for the build agent

One screen before the app. Nothing else: no system splash of its own, no second screen, no white flash.

## Fill
#06060d - LUCID's own manifest background_color and theme-color, verified against its live page. Not a colour sampled from a frame: a JPEG frame reads one step off in each channel, and that is how a wrong fill got into an earlier issue of this package.

## The mark: one number and one rule
The mark sits in a square box of 0.296 of the screen's short side, with the bitmap contained inside the box and never stretched to it.

    short side 360 dp -> box 107 dp, ink 107x107
    short side 390 dp -> box 115 dp, ink 115x115
    short side 411 dp -> box 122 dp, ink 122x122

android-res/splash_mark is that square canvas at each density, transparent outside the mark, so a layer-list that draws it at its intrinsic size reproduces the page exactly. android-res/splash_icon is a 288dp canvas with the same mark at the same size on it, for Android 12+.

## Timeline, shared by every program
The mark and its motion are each product's own. The rhythm is not:

    0.00 s  first painted frame, identical to the launch drawable
    0.50 s  the gesture settled
    0.70 s  fade begins
    0.90 s  fade complete
    1.15 s  overlay gone, the app is usable

The clock starts on the first painted frame, never at construction. A screen whose animation clock starts in the constructor is skipped entirely on a slow device and the user sees a blank window.

## Mark source size
Largest true source: lucid-ball.webp, 360x360, 378 px of ink at the largest shipped render. The Android 12+ slot needs about 460 px of ink at 4x, so the multiplier is 1.2x at 4x. Never downsize the source to save bytes.

## What is in here
    android-res/        splash_mark, splash_icon, launch_background.xml, colors.xml, values-v31/styles.xml
    android-splash/     the full-screen drawables at every density, the older aspect-safe set
    LUCID-web/            the opening screen itself: index.html, the open script and the mark
