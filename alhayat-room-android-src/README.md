# alhayat-room-android — the phone shell for الحياة

The Android app for Al-Hayat Room (the live site at https://alhayat-room.aethongroup.workers.dev),
as a Trusted Web Activity. It carries no content of its own: it opens the live page in the phone's
Chrome engine, which is what gives the room real screen sharing (`getDisplayMedia` does not exist in
a WebView) and Chrome's own microphone prompt.

- package `com.alhayat.room`
- versionName `1.5.11`, versionCode `10511`
- label `الحياة`
- minSdk 21, targetSdk 34, one permission: INTERNET
- signing: from the environment, never from a file in this repository —
  `AH_KEYSTORE_PATH` (a PKCS12/JKS file decoded from `AH_KEYSTORE_B64` by the workflow),
  `AH_KEYSTORE_PASSWORD`, `AH_KEY_ALIAS`, optional `AH_KEY_PASSWORD`

## Build

    printf 'sdk.dir=%s\n' "$ANDROID_HOME" > local.properties
    gradle assembleRelease            # or ./gradlew once the wrapper is committed
    # output: app/build/outputs/apk/release/app-release.apk

JDK 17 and Android SDK 34 (platform + build-tools 34.0.0) are what this was built with.

## Digital Asset Links

An installed Trusted Web Activity only loses its address bar when
`https://alhayat-room.aethongroup.workers.dev/.well-known/assetlinks.json` lists the SHA-256 of the
certificate this APK is signed with, under `package_name: com.alhayat.room`. That file is served by
the room Worker (`alhayat-room/app/.well-known/assetlinks.json` in the main tree), so a new signing
key means one line there and a deploy.

## What is deliberately not here

- No WebView. A WebView shell would need MediaProjection plus a JS bridge to replace
  `getDisplayMedia`, and that is a second implementation of something Chrome already does.
- No permissions of its own beyond INTERNET: the mic and the screen picker belong to Chrome.
- No content: the page is the product, and a page update reaches every phone without a new APK.
