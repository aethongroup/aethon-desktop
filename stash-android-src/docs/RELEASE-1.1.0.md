# Releasing STASH 1.1.0

| | |
|---|---|
| versionName | `1.1.0` |
| versionCode | `10100` |
| release tag | `stash-android-v1.1.0` |

## Why there is no version number to edit in the tree

`build.sh` takes the version as an input and stops without it (`VNAME`, `VCODE`), on purpose: a defaulted version is a
build nobody can describe afterwards. So nothing in `app/` carries a version, and the numbers above are what you give
the build.

## Why 10100

`tools/make-update-json.sh` derives the versionCode of a published release as `major*10000 + minor*100 + patch`.
For 1.1.0 that is `1*10000 + 1*100 + 0 = 10100` (checked by running the script). The APK's own versionCode must
equal that number: the in-app updater offers an update when the feed's code is higher than the installed one, and
accepts the downloaded file only if the APK's own code is higher than the installed one too. 10100 is above every
1.0.x code under that formula (1.0.12 is 10012) and above the small codes the earlier test builds used (1 to 9).

If the build on your phones was made with a different scheme and carries a code of 10100 or more, this number will
not be offered as an update. Check the installed code once before publishing:

    adb shell dumpsys package com.aethon.stash | grep versionCode

## Build

    VNAME=1.1.0 VCODE=10100 KS=/path/to/keystore.jks KS_PASS_FILE=/path/to/pass ./stash-android-src/build.sh

The build verifies the signed APK says exactly that name and code, and that it was signed with the recorded key.
Unit tests run in the same build (`tests/Tests.java`, now with section 9 for this release).

## Publish

1. Create the release `stash-android-v1.1.0` and attach `STASH-1.1.0.apk`.
2. Write the feed entry from the file itself:

       tools/make-update-json.sh STASH-1.1.0.apk 1.1.0

   It must print `"versionCode":10100`. Put that into `update.json` on the `stash-channel` release.
3. The payload stamp (`tools/release/stash-payload-stamp.py --version 1.1.0 --commit <sha>`) takes the same
   `VNAME`, so it cannot disagree with the manifest.

## Before publishing

`CHANGES-2026-12-15.md` ends with a list of things to try on a phone. The gate in `what-the-gate-proves.md` runs on an
emulator and cannot say anything about the new features (Wi-Fi only, background audio, playlists) or about the
sites the app is for.
