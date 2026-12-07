# LUCID Android source

This is the Capacitor 6 project the Android APK is built from. It is the only place the Android
app is built: the APK is produced by .github/workflows/lucid-build-android.yml on a GitHub runner,
never on a workstation, so the artifact can be traced to a commit and a payload tag.

- `www/` is the web tree. The build replaces it from the payload release named by the workflow
  input, so nothing here is the source of truth for the interface.
- `android/` is the generated Gradle project (Capacitor 6, appId com.aethon.lucid, versionName and
  versionCode come from the workflow input at build time).
- Signing: the workflow expects a keystore from repository secrets. With no keystore it builds a
  debug-signed APK and says so in the artifact name; it never silently ships an unsigned release.

## www/

`www/` holds exactly one file, `native.js`, the app-only bridge. It is not the app's web:
the web comes from `lucid-web`, which the payload build copies into the APK's
`assets/public` (`tools/release/make-payload.mjs`), and the android workflow then
`cp -a`s that payload into the project. Anything else in `www/` is drift and
make-payload fails on it.

`capacitor.config.json` still says `webDir: "www"`, so a manual `npx cap copy` would put
this directory into the app and wipe the real web. Do not run it; the workflow does the
copy explicitly and checks the result.

## The launch surface, and why it is closed the way it is

Settled 2026-12-07, after the opening-screen standard came round. Do not re-open it without new
evidence about the artwork itself.

What the launch shows, in order:

1. Android's own system splash (12 and up). It draws `windowSplashScreenAnimatedIcon`
   (`@drawable/splash_icon`) inside a fixed 288dp box; the ink inside that icon is 0.400 of the box,
   so the mark is **115dp on every device**.
2. The app window, whose background is built in `MainActivity.onCreate` before `super.onCreate`:
   `#06060D` with `splash_mark.png` drawn at that same 115dp, centred (below Android 12 the starting
   window is the layer-list, which draws `splash_mark.png` at its intrinsic **107dp**; the window and
   the page follow it there).
3. The page's opening screen, `lucid-web/lucid-open.js`, whose first painted frame is the orb at the
   same size - 115dp on Android 12+, 107dp below it, read from the WebView's user agent - with both
   aurora glows at opacity 0. It holds that frame until t=0.18s, then grows to `S1 = S0 * 1.52`.

The size is a constant, not a fraction of the screen. It was 0.296 of the short side until 1.9.27,
which made the page's mark 122dp on a 412dp-wide screen against the platform splash's 114dp: an 8dp
step at the hand-over, then a 1.52x growth on top of it. Measured, not argued - the gate's own two
numbers from the same run. A browser and the desktop shell have no splash to match and still use the
fraction.

So frames 2 and 3 are the same size to within a couple of pixels, and the hand-over between them
does not step. That was measured, not assumed: the splash drawable's ink is 282/960, 378/1280 and
210/720, and the page's S0 is 0.296.

Frame 1 is a different render of the same orb, at a different size, for a few hundred milliseconds.
That is accepted, on purpose:

- The system splash cannot be sized from code. It takes its drawable and its background from theme
  resources, and for an adaptive or non-adaptive icon the platform picks the drawn size inside a
  288dp box (864px at 3x, 1152px at 4x).
- No asset we hold is big enough to fill that box honestly. The splash orb tops out at 378px of ink,
  the launcher foreground at 432px, `lucid-ball.webp` at 360px, `source-mark.png` at 465px.
  `icon.svg` is a vector but it is a different drawing - a plain violet sphere - and `icon-1024.png`
  is the launcher artwork, not the splash orb.
- Unifying on one mark therefore means either changing the opening screen the user has already seen
  and approved, or changing the icon in his app drawer. Both are more visible than two renders of
  the same orb in sequence, and the orb is a soft gradient that survives an upscale far better than a
  hard-edged logo would.

Consequences, so nobody "fixes" them later:

- `windowSplashScreenAnimatedIcon` is deliberately unset. Setting it to `icon-1024.png` would change
  the mark; setting it to `splash_mark.png` would draw 378px of ink in a 1152px box.
- `splash_mark.png` is trimmed to its ink (canvas == ink), so the 0.296 fraction is what gets drawn.
  If a padded export is ever substituted, the fraction has to be recomputed, not inflated.
- 0.482 of the short side is wrong for this app. That number came from a headless screenshot taken
  with a virtual-time budget, which lands well past the 0.18s mark with the aurora bloom already up.
  The orb is 0.296 at the first frame.
