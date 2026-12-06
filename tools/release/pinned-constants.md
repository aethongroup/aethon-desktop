# Pinned constants in the build system

Every hash below is a payload's own bytes, recorded so a build can prove what it was given. None of them can be derived: deriving the value from the thing you are checking would check nothing.

The rule: a pinned constant carries a note in the file saying what it is pinned to and what makes it stale. A new payload gets a new workflow or an updated dispatch input. Editing one of these numbers to make a build pass is how a proof becomes a formality.

| file | hashes | pinned to | release it names |
| --- | --- | --- | --- |
| `.github/workflows/cortex-apk-516.yml` | 1 | payload bytes | cortex-android-v5.15.1/CORTEX-Android-5.15.1.apk |
| `.github/workflows/eon-android-1123-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/eon-android-1123b-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/eon-android-1125-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/eon-android-124-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/eon-android-offline-test.yml` | 1 | payload bytes | - |
| `.github/workflows/forge-apk-108.yml` | 1 | payload bytes | forge-v1.0.7/FORGE-Android.apk |
| `.github/workflows/forge-apk1.yml` | 1 | payload bytes | - |
| `.github/workflows/forge-desk-1012.yml` | 1 | payload bytes | forge-desktop-v1.0.10/FORGE-Setup.exe |
| `.github/workflows/forge-v101.yml` | 1 | payload bytes | - |
| `.github/workflows/forge-v102.yml` | 1 | payload bytes | - |
| `.github/workflows/gate-sentrix-android-210.yml` | 2 | payload bytes | - |
| `.github/workflows/lucid-android-192-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/lucid-android-193-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/lucid-android-196.yml` | 1 | this APK is not signed with the established LUCID key; refusing to pub | v2.11.1/apktool_2.11.1.jar |
| `.github/workflows/lucid-desk-195-linux.yml` | 5 | packaged app.js is not the v61 payload; packaged index.html is not the | lucid-web-v61/lucid-web-v61.tar.gz |
| `.github/workflows/lucid-desk-195-mac.yml` | 5 | packaged app.js is not the v61 payload; packaged index.html is not the | lucid-web-v61/lucid-web-v61.tar.gz |
| `.github/workflows/lucid-desk-195-win.yml` | 5 | packaged app.js is not the v61 payload; packaged index.html is not the | lucid-web-v61/lucid-web-v61.tar.gz |
| `.github/workflows/lucid-desk-196-linux.yml` | 16 | packaged app.js is not the expected payload; packaged index.html is no | lucid-payload-v65/lucid-desktop-v65.tar.gz; lucid-payload-v6 |
| `.github/workflows/lucid-desk-196-mac.yml` | 7 | packaged app.js is not the expected payload; packaged index.html is no | lucid-payload-v65/lucid-desktop-v65.tar.gz |
| `.github/workflows/lucid-desk-196-win.yml` | 16 | packaged app.js is not the expected payload; packaged index.html is no | lucid-payload-v65/lucid-desktop-v65.tar.gz; lucid-payload-v6 |
| `.github/workflows/lucid-offline-test.yml` | 1 | payload bytes | - |
| `.github/workflows/lucid-v50-runtime.yml` | 1 | payload bytes | - |
| `.github/workflows/lucid-v53-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/lucid-v55-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/lucid-v56-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/lucid-v57-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/lucid-v58-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/lucid-window-controls-e2e.yml` | 3 | payload app.js is not the expected build; payload index.html is not v6 | - |
| `.github/workflows/omniverse-flow.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-flow2.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-flow3.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-flow52.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-pub461.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-v330.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-v340.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-v370.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-v380.yml` | 1 | payload bytes | - |
| `.github/workflows/omniverse-v390.yml` | 1 | payload bytes | - |
| `.github/workflows/prism-android-1051-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/prism-android-1052-gate.yml` | 2 | payload bytes | - |
| `.github/workflows/prism-apk-1051.yml` | 1 | payload bytes | prism-android-v1.0.50/PRISM-Android-1.0.50.apk |
| `.github/workflows/prism-apk-150.yml` | 1 | payload bytes | prism-android-v1.0.49/PRISM-Android-1.0.49.apk |
| `.github/workflows/prism-desk-1054.yml` | 1 | embedded index.html is not the live DATUM build | prism-v1.0.44/PRISM-1.0.44-amd64.deb; prism-v1.0.44/PRISM-Se |
| `.github/workflows/prism-desk-1056.yml` | 8 | payload index.html is not the verified one; payload main.js is not the | prism-v1.0.44/PRISM-1.0.44-amd64.deb; prism-v1.0.44/PRISM-Se |
| `.github/workflows/prism-v1014.yml` | 1 | payload bytes | - |
| `.github/workflows/prism-v1015.yml` | 1 | payload bytes | - |
| `.github/workflows/prism-v1016.yml` | 1 | payload bytes | - |
| `.github/workflows/pub-eon-android.yml` | 1 | payload bytes | $TAG/$f |
| `.github/workflows/pub-lucid-android.yml` | 1 | payload bytes | $TAG/$f |
| `.github/workflows/pub-sentrix-android.yml` | 1 | payload bytes | $TAG/$f |
| `.github/workflows/sentrix-android-222-gate.yml` | 1 | payload bytes | - |
| `.github/workflows/sentrix-offline-test.yml` | 1 | payload bytes | - |
| `.github/workflows/styled-lucid-apk140.yml` | 2 | payload bytes | - |
| `.github/workflows/styled-lucid-apk141.yml` | 2 | payload bytes | - |
| `.github/workflows/styled-lucid-flow.yml` | 1 | payload bytes | - |
| `.github/workflows/styled-prism-1018.yml` | 1 | payload bytes | - |
| `.github/workflows/styled-prism-1019.yml` | 1 | payload bytes | - |
| `.github/workflows/styled-prism-1020.yml` | 2 | payload bytes | - |
| `.github/workflows/styled-prism-1021.yml` | 2 | payload bytes | - |
| `.github/workflows/styled-prism-1022.yml` | 2 | payload bytes | - |
| `.github/workflows/styled-prism-1023.yml` | 2 | payload bytes | - |

## Swept and parameterised (no pinned bytes left)

- `lucid-android-196.yml`: payload, index and app hashes come from dispatch inputs; styles.css and lucid-device.js are hashed out of the downloaded tarball and the packaged copy compared against that.

## Not constants, by design

- `tools/release/build-prism-apk.sh` reads the versionCode off the shipped APK and compares the finished APK's assets against the tarball it built from, so it carries no payload hash of its own.
