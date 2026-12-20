# Android permissions, per shipped build

Every APK we publish, the permissions it actually declares, and the ones Google's own Play Protect
guidance names. Read this before changing a manifest because a phone showed a warning, and update it
when a product ships a new permission.

## 2026-12-20: the re-run inventory, every APK we ship

The 10 December list went stale the moment FERRY, Al-Hayat Room, the hub and REDLINE published again, so the
whole fleet was re-read from the artifacts the feed serves, not from the newest release of each product. Every
row below was read out of the APK itself with `tools/android/replace/apk-facts.py` on 2026-12-20, and the four
permissions checked are the ones named in "What Google actually says" below: `RECEIVE_SMS`, `READ_SMS`,
`BIND_NOTIFICATION_LISTENER_SERVICE`, `BIND_ACCESSIBILITY_SERVICE`.

**None of the four appears in any APK we ship.** The manifest was also read for a notification-listener or
accessibility service declaration (`NotificationListenerService`, `AccessibilityService`) and none carries one
either, which matters because a listener is a service binding and would not necessarily show up as a
uses-permission. CORTEX full is on the list at 5.87.8 and reads none: the listener that 5.87.3 carried was
moved to the sideload edition on 2026-12-18 and has not come back.

| product | package | version | targetSdk | Play Protect's four |
| --- | --- | --- | --- | --- |
| ALHAYAT | `com.datum.alhayat` | 2.7.14 | 33 | none |
| ALHAYAT-ROOM | `com.alhayat.room` | 1.5.39 | 33 | none |
| ALMAHDY | `com.aethon.almahdy` | 1.0.29 | 34 | none |
| CORTEX | `com.aethon.omniverse` | 5.87.8 | 34 | none |
| CORTEX full | `com.aethon.omniverse.full` | 5.87.8 | 34 | none |
| DATUM TV | `com.datum.tv` | 1.0.4 | 34 | none |
| EON | `com.aethon.eon` | 1.12.31 | 34 | none |
| FERRY | `app.ferry` | 0.1.18 | 34 | none |
| FORGE | `dev.aethongroup.forge` | 1.0.47 | 34 | none |
| HUB | `group.datum.hub` | 1.1.20 | 34 | none |
| IDENT | `app.sentrix` | 2.2.71 | 34 | none |
| LUCID | `com.aethon.lucid` | 1.10.81 | 34 | none |
| NUR | `com.aethon.nur` | 1.0.15 | 34 | none |
| ORION | `com.aethon.orion` | 0.6.5 | 34 | none |
| PRISM | `dev.aethongroup.prism` | 1.0.146 | 34 | none |
| REDLINE | `group.aethon.overdrive` | 0.8.56 | 34 | none |
| STASH | `com.aethon.stash` | 1.1.5 | 34 | none |

That is the answer that closes the question this document was opened for: the warning string is about a
sensitive-data permission, and no build we hand a person requests one.

## 2026-12-18: the CORTEX edition split, and a re-run of every row

**The split, and why it must not be re-merged.** CORTEX ships in three editions from one source tree
(`cortex-android-src/`), and the notification listener lives in exactly one of them:

| edition | package id | notification listener | published? |
| --- | --- | --- | --- |
| `plain` | `com.aethon.omniverse` | no | yes - the feed row `cortex/android` |
| `full` | `com.aethon.omniverse.full` | **no, since 2026-12-18** | yes - the feed row `cortex-full/android` |
| `sideload` | `com.aethon.omniverse.sideload` | yes | **no** - no feed row, no install-page row |

`BIND_NOTIFICATION_LISTENER_SERVICE` is one of the four permissions Google's Play Protect text names for
"can request access to sensitive data", and the `full` edition - the one the feed serves - was measured
carrying it on 5.87.3, as a uses-permission *and* as an exported `NotificationListenerService`
(`com.aethon.omniverse.OmniNotifications`). The capability is real, so it was moved rather than deleted:
the manifest now lives at `cortex-android-src/app/src/sideload/AndroidManifest.xml`, and
`cortex-android-build.yml` fails any published edition that declares it again. Re-merging the two means
putting a Play Protect block back in front of a browser install, which is the thing the 7 December report
was about.

**Every Android row re-read on 2026-12-18** from the artifacts with pyaxmlparser (feed
`2026-12-18T14:17:44Z`). targetSdk 34 everywhere except both Al-Hayat builds at 33.

| product | package | version | targetSdk | Play Protect's four | REQUEST_INSTALL_PACKAGES | MANAGE_EXTERNAL_STORAGE |
| --- | --- | --- | --- | --- | --- | --- |
| ALHAYAT | `com.datum.alhayat` | 2.7.7 | 33 | none | yes | no |
| ALHAYAT-ROOM | `com.alhayat.room` | 1.5.26 | 33 | none | yes | no |
| ALMAHDY | `com.aethon.almahdy` | 1.0.26 | 34 | none | yes | no |
| CORTEX | `com.aethon.omniverse` | 5.87.7 | 34 | none | yes | yes |
| CORTEX full | `com.aethon.omniverse.full` | 5.87.3 | 34 | **notification listener** | no | yes |
| DATUM TV | `com.datum.tv` | 1.0.4 | 34 | none | no | no |
| EON | `com.aethon.eon` | 1.12.28 | 34 | none | yes | no |
| FERRY | `app.ferry` | 0.1.17 | 34 | none | yes | no |
| FORGE | `dev.aethongroup.forge` | 1.0.44 | 34 | none | yes | no |
| HUB | `group.datum.hub` | 1.1.20 | 34 | none | yes | no |
| HUB 1.1.10 | `group.datum.hub` | 1.1.10 | 34 | none | no | no |
| IDENT | `app.sentrix` | 2.2.71 | 34 | none | yes | no |
| LUCID | `com.aethon.lucid` | 1.10.73 | 34 | none | yes | no |
| NOUR | `com.aethon.nur` | 1.0.13 | 34 | none | yes | no |
| ORION | `com.aethon.orion` | 0.5.2 | 34 | none | yes | no |
| PRISM | `dev.aethongroup.prism` | 1.0.140 | 34 | none | yes | no |
| REDLINE | `group.aethon.overdrive` | 0.8.43 | 34 | none | yes | no |
| STASH | `com.aethon.stash` | 1.1.5 | 34 | none | yes | yes |

RECEIVE_SMS, READ_SMS and ACCESSIBILITY appear in no build. The table below is the 10 December snapshot,
kept because the numbers in it are what that day's artifacts carried; where it disagrees with the table
above, the table above is the one read from a package.

## Where the numbers come from

Read from the shipped artifact, not from source: `pyaxmlparser` on the release asset, which parses the
binary `AndroidManifest.xml` inside the APK. A `strings` pass over that file is not an inventory, it
shows names that may never be declared. To re-derive any row:

```
pip install pyaxmlparser
python3 -c "from pyaxmlparser import APK; a=APK('X.apk'); print(a.package, a.version_name, a.version_code, a.get_min_sdk_version(), a.get_target_sdk_version(), sorted(a.get_permissions()))"
```

The asset each row was read from, and the first 16 hex of its sha256:

| product | release asset read | sha256[:16] |
| --- | --- | --- |
| REDLINE | `redline-downloads` `v0.8.41` `REDLINE-android.apk` | `8cce0f561103ea5a` |
| Nour | `nur-android-v1.0.3` `Nour.apk` | `ec8397a19dd4d0d4` |
| PRISM | `prism-android-v1.0.112` `PRISM-Android-1.0.112-release.apk` | `54ac4cfe8fd6ee87` |
| Al-Hayat | `alhayat-android-v2.3.0` `AlHayat-2.3.0.apk` | `deb99bc5608ef000` |
| LUCID | `lucid-android-v1.10.2` `LUCID-1.10.2-release.apk` | `9a943ecdb92af556` |
| EON | `eon-android-v1.12.13` `EON-Android-1.12.13.apk` | `991bf8936b5d1261` |
| CORTEX | `cortex-android-v5.16.20` `CORTEX-Android-5.16.20-release.apk` | `55379d901036f7f7` |
| FORGE | `forge-android-v1.0.12` `FORGE-Android-1.0.12-release.apk` | `9a7de775d9f50869` |
| Almahdy | `almahdy-android-v1.0.23` `Almahdy-Android-1.0.23-release.apk` | `c2b8f67e8d599346` |
| STASH | `stash-android-v1.0.2` `STASH-1.0.2.apk` | `e219f30c09027b17` |
| Sentrix | `sentrix-android-v2.2.15` `Sentrix-Android-2.2.15.apk` | `caca4bdac9d08319` |
| IDENT sideload | `ident-android-v2.2.24` `IDENT-Android-2.2.24.apk` | `74ac5950b586670f` |
| IDENT store | `ident-android-store-v2.2.24` `IDENT-Android-2.2.24-store.apk` | `0f4836d5067e6cc0` |

## The inventory

| product | package | version (code) | min / target SDK | permissions declared | names a Play Protect permission | special access / install | source manifest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REDLINE | `group.aethon.overdrive` | 0.8.40 (54) | 26 / 34 | `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `PACKAGE_USAGE_STATS`, `POST_NOTIFICATIONS`, `SYSTEM_ALERT_WINDOW` | **none** | `FOREGROUND_SERVICE_SPECIAL_USE`, `PACKAGE_USAGE_STATS`, `SYSTEM_ALERT_WINDOW` | not in this repo: `aethongroup/overdrive`, `android/app/src/main/AndroidManifest.xml` |
| Nour | `com.aethon.nur` | 1.0.3 (10003) | 23 / 34 | `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `INTERNET`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `REQUEST_INSTALL_PACKAGES`, `SCHEDULE_EXACT_ALARM`, `WAKE_LOCK` | **none** | `REQUEST_INSTALL_PACKAGES`, `SCHEDULE_EXACT_ALARM` | `nur-android-src/app/src/main/AndroidManifest.xml` |
| PRISM | `dev.aethongroup.prism` | 1.0.112 (10112) | 23 / 34 | `CAMERA`, `INTERNET`, `RECORD_AUDIO`, `REQUEST_INSTALL_PACKAGES`, `WRITE_EXTERNAL_STORAGE` | **none** | `REQUEST_INSTALL_PACKAGES` | `prism-android-src/app/src/main/AndroidManifest.xml` |
| Al-Hayat | `com.datum.alhayat` | 2.3 (14) | 21 / 33 | `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PROJECTION`, `INTERNET`, `POST_NOTIFICATIONS`, `RECORD_AUDIO`, `REQUEST_INSTALL_PACKAGES` | **none** | `REQUEST_INSTALL_PACKAGES` | not in this repo (the gate is `alhayat-android-gate/`) |
| LUCID | `com.aethon.lucid` | 1.10.2 (20002) | 22 / 34 | `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `INTERNET`, `POST_NOTIFICATIONS`, `RECORD_AUDIO` | **none** | `FOREGROUND_SERVICE_SPECIAL_USE` | `lucid-android-src/android/app/src/main/AndroidManifest.xml` |
| EON | `com.aethon.eon` | 1.12.13 (11213) | 22 / 34 | `INTERNET`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK` | **none** | none | `eon-android-src/android/app/src/main/AndroidManifest.xml` |
| CORTEX | `com.aethon.omniverse` | 5.16.20 (51620) | 23 / 34 | `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_WIFI_STATE`, `CAMERA`, `EXPAND_STATUS_BAR`, `FLASHLIGHT`, `INTERNET`, `MANAGE_EXTERNAL_STORAGE`, `POST_NOTIFICATIONS`, `READ_EXTERNAL_STORAGE`, `RECORD_AUDIO`, `REQUEST_DELETE_PACKAGES`, `WRITE_EXTERNAL_STORAGE`, `WRITE_SETTINGS` | **none** | `EXPAND_STATUS_BAR`, `FLASHLIGHT`, `MANAGE_EXTERNAL_STORAGE`, `REQUEST_DELETE_PACKAGES`, `WRITE_SETTINGS` | `cortex-android-src/app/src/main/AndroidManifest.xml` (full build adds `app/src/full/AndroidManifest.xml`) |
| FORGE | `dev.aethongroup.forge` | 1.0.12 (12) | 23 / 34 | `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `CAMERA`, `INTERNET`, `POST_NOTIFICATIONS`, `RECORD_AUDIO`, `WRITE_EXTERNAL_STORAGE` | **none** | none | `forge-android-src/AndroidManifest.xml` |
| Almahdy | `com.aethon.almahdy` | 1.0.23 (10023) | 23 / 34 | `CAMERA`, `INTERNET`, `POST_NOTIFICATIONS`, `RECORD_AUDIO`, `REQUEST_INSTALL_PACKAGES` | **none** | `REQUEST_INSTALL_PACKAGES` | `almahdy-android-src/app/src/main/AndroidManifest.xml` |
| STASH | `com.aethon.stash` | 1.0.2 (3) | 26 / 34 | `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC`, `INTERNET`, `MANAGE_EXTERNAL_STORAGE`, `POST_NOTIFICATIONS`, `READ_EXTERNAL_STORAGE`, `READ_MEDIA_AUDIO`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `REQUEST_INSTALL_PACKAGES`, `WAKE_LOCK`, `WRITE_EXTERNAL_STORAGE` | **none** | `MANAGE_EXTERNAL_STORAGE`, `REQUEST_INSTALL_PACKAGES` | `stash-android-src/app/AndroidManifest.xml` |
| Sentrix | `app.sentrix` | 2.2.15 (23) | 23 / 34 | `INTERNET`, `REQUEST_INSTALL_PACKAGES` | **none** | `REQUEST_INSTALL_PACKAGES` | `android/sentrix/AndroidManifest.xml` |
| IDENT (sideload) | `app.sentrix` | 2.2.24 (33) | 23 / 34 | `ACCESS_NETWORK_STATE`, `INTERNET`, `REQUEST_INSTALL_PACKAGES` | **none** | `REQUEST_INSTALL_PACKAGES` | `android/sentrix/AndroidManifest.xml` |
| IDENT (store) | `app.sentrix` | 2.2.24 (32) | 23 / 34 | `ACCESS_NETWORK_STATE`, `INTERNET` | **none** | none | `android/sentrix/AndroidManifest.xml` |

`names a Play Protect permission` is not an opinion: it is the four permissions in the next section,
which are the only ones Google's published guidance ties to a warning string.

## What Google actually says a Play Protect warning is about

Source: <https://developers.google.com/android/play-protect/warning-dev-guidance>, read 2026-12-10.

- **"This app can request access to sensitive data. This can increase the risk of identity theft or
  financial fraud."** Two warnings use this string. The first blocks an install from an
  internet-sideloading source when the app declares any of `RECEIVE_SMS`, `READ_SMS`,
  `NOTIFICATION_LISTENER`, `ACCESSIBILITY`. The second is the Android Enterprise DPC enrollment block.
  No other documented warning uses this wording.
- **"This app was built for an older version of Android and does not include the latest privacy
  protections"** shows when `targetSdkVersion` is more than two versions below the device's API level.
- **"Play Protect hasn't seen this app before..."** and **"This app is unknown to Play Protect..."** are
  the unknown-app scan prompts. They are about the app being unknown to Google, not about permissions,
  and the page says an appeal will not remove them.
- **"Harmful App Blocked"** is a Potentially Harmful Application verdict; the prompt text varies by
  category.

## What this means for us

**No build we ship declares any of the four permissions behind the sensitive-data install block.** Every
row above reads `none` in that column. So no build can be blocked by that specific warning as documented.

That matters for the REDLINE report from 2026-12-07, where the recorded reason was the Arabic form of
"sensitive data": REDLINE declares `PACKAGE_USAGE_STATS` and `SYSTEM_ALERT_WINDOW`, and neither is on
Google's list for that string. Two readings are open, and the recorded text does not settle which:

1. The warning was one of the unknown-app or harmful-app prompts, and the wording was remembered rather
   than read off the glass. Nothing in the manifest would fix that; the route is the Play account and an
   appeal.
2. It was a warning this page does not document. Then the prompt's buttons are the tell: "Got it" means a
   block, "Scan app / Don't install app" or "Always send unknown apps / Send this time / Don't send" means
   the scan path.

What would settle it, next time: photograph the dialog, and record which buttons it offered and whether
the install was blocked or only warned.

**The one build that can hit the old-target warning is Al-Hayat**, at `targetSdkVersion 33` on
`minSdkVersion 21`. The rule is more than two versions below the device: an Android 16 handset (API 36)
warns on 33, an Android 15 handset (API 35) does not. Every other product is on 34.

## The precedent that already exists: a store variant with the updater permission stripped

IDENT ships twice under the same package `app.sentrix`: the sideload build (`versionCode 33`) declares
`REQUEST_INSTALL_PACKAGES`, and the store build (`versionCode 32`) does not. Same source manifest, one
variant. If a build ever has to lose `REQUEST_INSTALL_PACKAGES` or `MANAGE_EXTERNAL_STORAGE` for a
distribution route, that is the shape to copy rather than editing the one manifest everybody ships.

Products that would lose a feature, not just a permission, if `REQUEST_INSTALL_PACKAGES` went: Nour,
PRISM, Al-Hayat, Almahdy, STASH, Sentrix and IDENT sideload all declare it, which is every in-app updater
we have. `MANAGE_EXTERNAL_STORAGE` on CORTEX and STASH is all-files access, the heaviest permission in
the fleet.

## Unproven

- Whether removing `PACKAGE_USAGE_STATS` from REDLINE stops the dialog he saw. Only a hand install on his
  phone answers that, and it is being done as a build change by the REDLINE lane, not as evidence here.
- Whether the 2026-12-07 dialog was the sensitive-data block at all, for the reason above.

## Two defects found while taking the inventory

- **`redline-downloads` `v0.8.41` ships an APK whose `versionName` is `0.8.40`** (`versionCode 54`), while
  every desktop asset in that release is 0.8.41. Either the Android build did not bump or the asset was
  uploaded from the previous build.
- **Al-Hayat is two API levels behind the fleet** at `targetSdkVersion 33` while every other product is 34.
