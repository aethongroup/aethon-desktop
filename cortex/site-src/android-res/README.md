# CORTEX opening screen: Android assets

Applied from the opening-screen agent's package (cortex-opening-files-50a9dd96.zip) on 2026-12-07.
`android-res/` and `android-splash/` are as given; nothing in them was re-drawn here.

## The mark

`public/icons/splash.svg` is the vector original. Do not substitute a PNG: the vector re-renders at
any density, and it is the only version that survives a density nobody has thought of yet.

    public/icons/splash.svg                        sha256 c60f9d4c094ea309bc16c76d95b729024b8485621c29d6e8cd55bfb59438d946
    rasterised at density 2400 -> 1415 x 1546 ink  sha256 a4eea99494810649fcf04041e196f09d8809a9c1dae8a11762c84124caea0629
    shipped web mark, public/cortex-mark.png 476x512  sha256 0c13d046c8ceb702cf075ec7c744e40558a81f537c26feca57e463e9c8157fef

All three are the same drawing: identical three fill colours (#10b981, #ffd86b, #0f8f65), petals within
1% of the ink box, 0.88% alpha difference on the antialiased edges only. The 1415x1546 raster was
compared against the shipped mark by geometry and coverage, not by eye, before it was used.

## The one rule

A square box of 0.296 of the screen's short side, with the mark contained inside the box and never
stretched to it. Native sizes are derived from that rule, not from a second pair of ink constants.

    short side 360 dp -> box 107 dp, ink  98 x 107
    short side 390 dp -> box 115 dp, ink 106 x 115
    short side 411 dp -> box 122 dp, ink 112 x 122

Fill is #04100b, CORTEX's own manifest background_color and theme-color, read from the live page.

## Measured here, 2026-12-07

    fill in every full-screen drawable            rgb(4, 16, 11) = #04100b, exact
    ink / short side, android-splash              0.267-0.270 across, 0.292-0.295 down
    splash_mark drawable-mdpi                     107 x 107 canvas, ink 98 x 107, aspect 1.0918
    mark aspect from the vector                   1546 / 1415 = 1.0926
    largest ink anywhere                          splash_icon xxxhdpi, 390 x 426 px
    source raster                                 1415 x 1546, so no asset is upscaled
    Android 12+ inner circle                      192 dp; mark diagonal 145 dp, so it is not masked

## Timeline, shared by every program

    0.00 s  first painted frame, identical to the launch drawable
    0.50 s  the gesture settled
    0.70 s  fade begins
    0.90 s  fade complete
    1.15 s  overlay gone, the app is usable

The clock starts on the first painted frame, never at construction: a screen whose animation clock
starts in the constructor is skipped on a slow device and the user sees a blank window.

## Not tested

No Android SDK, gradle or device here, so the layer-list and the API 31+ splash style were checked as
files and arithmetic, not by launching an app. The Android 12+ path in particular has not been seen on
a screen.

## Pre-Android-12: the drawable, not the layer-list

`android/SplashMarkDrawable.java`, package `com.aethon.omniverse`. It shipped with no package line,
so it compiled into the default package and no activity could reference it; this copy declares the
package. It is constructible from XML, and that matters: a drawable built in `onCreate` is set after
the system has already drawn the starting window, so the person sees whatever the theme pointed at
and the drawable never appears.

    values/styles.xml, in the theme the launch activity applies:
        <item name="android:windowBackground">@drawable/splash_window</item>

    android-res/drawable/splash_window.xml:
        <com.aethon.omniverse.SplashMarkDrawable />

It sizes the box at draw time, `round(0.296 x shorter side)`, from the ink inside `splash_mark` rather
than from the bitmap canvas, so the transparent margin cannot shrink the mark.

    android/SplashMarkDrawable.java            sha256 8ef8eddadaf79bf8769ffe3e2bc9cf5696082e7eec398fe033e4d482ecc3d30e
    android-res/drawable/splash_window.xml     sha256 bb229a553904335917117dedfe866ae54c37060463d401e8245a76dbc93b8ce5

## Android 12 and above: the theme name is a fact, not a convention

The opening package named its style `SplashTheme`, and no manifest references that name, so on 31+
the `windowSplashScreen*` items did nothing at all. Read out of the built APK on the gate branch
(`CORTEX-Android-5.15.1.apk`, 2,351,796 bytes):

    package            com.aethon.omniverse
    launch activity    com.aethon.omniverse.MainActivity, category LAUNCHER
    versionName        5.15.1
    styles in resources.arsc   exactly one: AppTheme
    res/               six PNGs, no splash_mark and no splash_icon at any density

So the items belong under `AppTheme`, which is what the launch activity takes its theme from, and
`android-res/values-v31/styles.xml` now carries them there. Keep the real `AppTheme`'s parent and
`postSplashScreenTheme`: a values-v31 style replaces the whole style on API 31+, and the parent in
this file is the package's, not the wrapper's.

    android-res/values-v31/styles.xml          sha256 3815ae67f27c63d350e6121769e3fe402bf55c6f9a6bf1835ac19fad1951ab95

The APK is stale: it predates this package, so it has neither drawable at any density and its theme
has none of the splash items. The wrapper has to be rebuilt for any of this to reach a phone.

## splash_mark carries a transparent margin

The ink used to be flush with the canvas top and bottom (y 0 to 107 in a 107-tall canvas), so density
rounding could shave a row on one phone and not another. The canvas is now padded with transparent
pixels at 1 to 4 px per side by density, ink untouched: mdpi 109x109 with 98x107 of ink and a 1px
vertical margin, xxxhdpi 430x430 with 390x426 of ink and a 2px margin. Nothing else changed.

    android-res/splash_mark/drawable-mdpi/splash_mark.png   sha256 c900812304a527d68b7b14b7c12110e736c67dda8fcf5eed3ac8a3282bb60c07

## Not tested

No Android SDK, gradle, keystore or device here: no APK is built and no starting window has been
seen on a screen. `SplashMarkDrawable.java` has not been through javac.
