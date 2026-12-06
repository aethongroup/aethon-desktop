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
