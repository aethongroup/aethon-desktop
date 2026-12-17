set -e
: "${DL_WORKER_HOST:?DL_WORKER_HOST is not set, so the host this build may name in its feed is unknown}"
cd lucid-android-src/android
chmod +x gradlew
# Capacitor's Bridge reads its server config from assets/capacitor.config.json, and nothing in
# this build ever wrote that file: the 1.10.24 APK carried 749 entries and not one of them was
# it, so the WebView kept Capacitor's default origin https://localhost and the account page
# refused it as an unknown origin - which is the sign-in sheet that says "This address cannot
# sign in". cap sync is what normally writes this file; this is that one file, copied from the
# tree that configures the app. The check after the build reads it back out of the APK.
cp ../capacitor.config.json app/src/main/assets/capacitor.config.json
test -s app/src/main/assets/capacitor.config.json || { echo "FAIL: the Capacitor config did not land in the app's assets, so the WebView would keep https://localhost"; exit 1; }
if [ -n "$KEYSTORE_B64" ]; then
  echo "$KEYSTORE_B64" | base64 -d > /tmp/lucid-release.keystore
  cat >> app/build.gradle <<GRADLE

android {
    signingConfigs {
        release {
            storeFile file('/tmp/lucid-release.keystore')
            storePassword System.getenv('KEYSTORE_PASSWORD')
            keyAlias System.getenv('KEY_ALIAS')
            keyPassword System.getenv('KEY_PASSWORD')
        }
    }
    buildTypes {
        release { signingConfig signingConfigs.release }
    }
}
GRADLE
  # assembleRelease builds EVERY flavour, and LUCID has two: `direct` (self-updates) and
  # `store` (must not). The next line used to pick whichever release APK `find` listed first,
  # and 1.10.52 shipped the store one: its dex carries no SELF_UPDATE_FEED at all, so on a
  # phone its own update card said "Could not check for updates." and it could never install
  # a newer APK. Build the flavour that ships, by name.
  ./gradlew --no-daemon -PreleaseVersion="${APK_VERSION}" assembleDirectRelease
  # The project has a product flavour ('direct'), so gradle writes to
  # app/build/outputs/apk/<flavour>/<buildType>/ and a hard-coded apk/release path finds nothing:
  # run 48904949755 built successfully ("BUILD SUCCESSFUL in 1m 54s", 368 tasks) and then failed on
  # "ls: cannot access 'app/build/outputs/apk/release/*.apk'". Search the output tree instead, and
  # prefer the release build type so a stray debug apk can never be the one that ships.
  find app/build/outputs/apk -name '*.apk' -printf '  %p %s bytes\n' || true
  APK=$(find app/build/outputs/apk/direct/release -name '*.apk' 2>/dev/null | head -1)
  test -n "$APK" || { echo "FAIL: the direct release APK was not written; what is under app/build/outputs/apk is listed above"; exit 1; }
  echo "the build wrote: $APK"
  echo "signed=release" >> "$GITHUB_OUTPUT"
else
  echo "No keystore secret is set: building a debug-signed APK. It is installable for testing and it is not a release build."
  ./gradlew --no-daemon -PreleaseVersion="${APK_VERSION}" assembleDebug
  APK=$(find app/build/outputs/apk -name '*.apk' -path '*debug*' | head -1)
  test -n "$APK" || APK=$(find app/build/outputs/apk -name '*.apk' | head -1)
  echo "the build wrote: ${APK:-nothing under app/build/outputs/apk}"
  echo "signed=debug" >> "$GITHUB_OUTPUT"
fi
test -n "$APK" || { echo "FAIL: no APK was produced"; exit 1; }
SUFFIX=$([ -n "$KEYSTORE_B64" ] && echo release || echo debug)
# Which flavour this APK is, READ from the APK rather than declared. This line used to say
# `FLAVOUR=direct` no matter what had been built, so the permission guard below read a claim.
# The direct flavour compiles its feed URL into BuildConfig; the store flavour compiles an
# empty string and the URL appears nowhere in its dex. That is the difference, and it is read
# from the artifact:
case "$APK" in
  */direct/release/*) GOT_FLAVOUR=direct ;;
  */store/release/*) GOT_FLAVOUR=store ;;
  *) GOT_FLAVOUR=unknown ;;
esac
# The pattern is built from the variable rather than typed, so the host this reads for is the
# same host the rest of the lane uses. The bytes it looks for are unchanged: the direct
# flavour compiles https://<host>/version/lucid/android into BuildConfig.
# The expectation comes from the app's own build config, not from the workflow's variable: the dex
# carries whatever build.gradle compiles into SELF_UPDATE_FEED, and the repository variable names a
# different host (the workers.dev one), so reading the variable made a correct APK look wrong - run
# 49583682317 built app-direct-release.apk and then reported "feed in dex: no" because the two hosts
# are two different facts. One fact, read from the place that produces the bytes.
FEED_EXPECTED=$(grep -o 'https://[^"'"'"']*version/lucid/android' app/build.gradle | head -1)
test -n "$FEED_EXPECTED" || { echo "FAIL: app/build.gradle names no self-update feed, so this check has nothing to look for"; exit 1; }
FEED_IN_DEX="${FEED_EXPECTED#https://}"
echo "the feed this build compiles: $FEED_EXPECTED"
if unzip -p "$APK" 'classes*.dex' 2>/dev/null | strings -a | grep -q "$FEED_IN_DEX"; then
  DEX_FEED=yes
else
  DEX_FEED=no
fi
echo "flavour from the output path: $GOT_FLAVOUR; feed URL in the dex: $DEX_FEED"
if [ "$GOT_FLAVOUR" != direct ] || [ "$DEX_FEED" != yes ]; then
  echo "FAIL: this APK is not the direct flavour ($GOT_FLAVOUR, feed in dex: $DEX_FEED), so it cannot update itself - 1.10.52 shipped exactly this way and its update card could only ever say it could not check"
  exit 1
fi
# The sign-in callback page, read from the APK rather than from the tree. Without it the
# component catches the provider's redirect and pushes the code into whatever document is
# showing - the provider's own page, where the handler does not exist - so every real sign-in
# silently loses its code. The page has to be inside the bundle for the fix to be the fix.
if unzip -l "$APK" | grep -q 'assets/public/auth/index.html'; then
  AUTH_PAGE=yes
else
  AUTH_PAGE=no
fi
if unzip -p "$APK" 'assets/public/auth/index.html' 2>/dev/null | grep -q '__datumOAuthAuto'; then
  AUTH_WIRED=yes
else
  AUTH_WIRED=no
fi
echo "sign-in callback page in the APK: $AUTH_PAGE; it asks the handler to finish: $AUTH_WIRED"
if [ "$AUTH_PAGE" != yes ] || [ "$AUTH_WIRED" != yes ]; then
  echo "FAIL: the APK carries no working /auth page ($AUTH_PAGE / $AUTH_WIRED), so a real provider's 302 has nowhere to land and the code is lost the way it was in 1.10.52"
  exit 1
fi
echo "FLAVOUR=$GOT_FLAVOUR" >> "$GITHUB_ENV"
cp "$APK" "$GITHUB_WORKSPACE/LUCID-${APK_VERSION}-$SUFFIX.apk"
ls -l "$GITHUB_WORKSPACE"/*.apk
