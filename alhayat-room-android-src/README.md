# alhayat-room-android — الحياة as an app of its own

The Android app for Al-Hayat Room. From 1.6.0 it is not a shell around the page: every screen is built
from Android views, and it talks to the room's own API for the account, the progress and the chat. The page
at https://alhayat-room.aethongroup.workers.dev stays as it is for desktop and for a browser.

- package `com.alhayat.room` (unchanged, so 1.6.0 installs over the 1.5.x shell as an ordinary update)
- versionName `1.6.0`, versionCode `10600`
- label `الحياة`, minSdk 21, targetSdk 34, one permission: INTERNET
- no dependencies at all: the app is built from the Android SDK alone
- signing: from the environment, never from a file in this repository —
  `AH_KEYSTORE_PATH` (a PKCS12 decoded from the secret by the workflow), `AH_KEYSTORE_PASSWORD`,
  `AH_KEY_ALIAS`, optional `AH_KEY_PASSWORD`

## What is in the first cut, and what is not

In: the opening, the account (name + PIN, the same account the page uses), the room (presence and chat),
subjects → units → lessons, the lesson reader for all four block kinds, choice and fill exercises marked in
the app and synced through the room's progress route, the progress screen, settings for Arabic/English,
day/night/auto and the accent, and the update receiver and announcer.

Out, and each is out for a reason rather than for effort:

- **Screen share and voice.** They need camera and microphone permissions, a peer to share to, and a media
  pipeline. The app carries no such permission today, because a permission in the manifest that no screen
  uses is a promise the app does not keep. The room's `signal` route is untouched and stays ready.
- **The code section.** See the first fact below.
- **The simulated Office windows** (`sim.js` in the page) that the `task` exercises are checked against. In
  the app a task exercise shows its prompt, says in his language that it is done in the room page, and is
  **not counted**. `MainActivity.markExercise` is the only thing that writes progress and no task exercise
  reaches it.
- **The in-place code explainer** (`explain.js`), which belongs with the code section.
- **The picture** (camera + the `pic` route), which needs the camera permission.

## Two facts the next person will want before they touch this

1. **`/run` answers `{available:false}` in production.** The standalone server (`alhayat-room/server/room-server.js`)
   really executes javascript, python, bash, php, ruby, r and sql through `child_process`; the deployed
   Durable Object (`alhayat-room/deploy/src/room.js`) answers `available:false` and always has. So the
   languages the page offers are not the languages a person can run in the app they install: only what runs
   inside the app itself (JS/TS/HTML in a WebView, Python through Pyodide) ever runs. Do not add a language
   to the page on the assumption that the server will run it.
2. **Progress merges per section, newest wins, and per exercise it is a union.** `mergeProgress` on the
   server unions the exercise flags and never un-sets one, and `mergeView` keeps the newer section. That is
   why a phone and a browser can share one record without either wiping the other - and why the app merges
   the server's copy into its own the same way (`MainActivity.mergeIntoLocal`). A client that wrote its whole
   progress over the server's would erase whatever the other device had done.

## Build

    node tools/alhayat-room/gen-android-content.mjs       # the lessons and strings, from alhayat-room/app
    printf 'sdk.dir=%s\n' "$ANDROID_HOME" > local.properties
    ./gradlew assembleRelease
    # output: app/build/outputs/apk/release/app-release.apk

The generated assets (`app/src/main/assets/content.json`, `i18n.json`) are not committed: they are built
from `alhayat-room/app/content.js` and `i18n.js` every time, because a committed copy is a second source for
the lessons and the second source is the one that goes stale.

## Frames

`.github/workflows/alhayat-room-android-frames.yml` builds a debug APK, runs the room's own server on the
runner, points the app at it with the `base` extra, and presses the real controls through
`tools/android/tap-text.py` (which reads the accessibility tree, not a coordinate). It uploads the room, a
lesson, an exercise marked, and the settings in both themes.
