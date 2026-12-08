# IDENT Android wrapper (package app.sentrix)

The whole app: a WebView that loads the console, plus the splash, the updater and the window
insets handling that keeps content out from under the status bar and the gesture bar.

Built with the plain Android tools rather than Gradle, so a build is three commands and no
network:

    VC=18 VN=2.2.10 ./build.sh

`build.sh` needs `JAVA_HOME`, an SDK with `build-tools/34.0.0` and `platforms/android-34`
(set `SDK` if it is somewhere else), and the release keystore at `$HOME/sentrix-release.jks`
with its password in `$HOME/.sx-ks-pass` (`KS` and `KS_PASS_FILE` override both). It refuses to
run if the keystore is missing rather than signing with a debug key, because a differently
signed APK cannot install over one that is already on a phone.

In CI the keystore comes from the repository secrets `SENTRIX_KEYSTORE_BASE64` and
`SENTRIX_KEYSTORE_PASSWORD`.

What each file is:

- `src/app/sentrix/MainActivity.java` - the WebView, the download bridge, the insets listener
  that pads the root view (cutout on the sides and top, max of ime, navigation bars and system
  gestures at the bottom) and the single `insets status=...` log line the safe-area gate reads.
- `src/app/sentrix/Splash.java`, `SplashMarkDrawable.java` - the opening screen drawn before
  the WebView paints.
- `src/app/sentrix/AethonUpdate.java` - the update check against the downloads host.
- `assets/` - the console itself (`index.html`, `app.js`, `engine.js`, `ota.js`, `i18n.js`) and
  the opening-screen script `sentrix-open.js`.
- `res/` - icons, splash drawables and the theme.
