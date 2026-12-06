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
