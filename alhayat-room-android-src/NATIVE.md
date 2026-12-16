# The native screens, and what is still unproved

Branch `feat/alhayat-room-native-screens`. This is source, not a release. Nothing here has been
compiled: Gradle in this sandbox cannot resolve `com.google.gms.google-services:4.6.0` offline, so the
first compile is CI's. Read the status line at the bottom before trusting any of it.

## What it is

`app/src/main/java/com/datum/alhayat/nativeui/` is the app's own screens: no WebView, no bundled page,
the same server called over HTTP. `MainActivity` keeps the WebView path behind `NATIVE_UI` (currently
`true`), so the shipped shell is still in the tree and the switch goes back in one line.

- `Palette` - the page's colours in both themes, in one place. Screens never use a literal colour.
- `Api` - `/account` (POST) and `/state` (GET) against `ROOM_BASE`. Same protocol as the page: an
  account made here is the account the browser opens, because it is the same name, PIN and token.
- `NativeRoot` - the surface: ground colour, layout direction, one place to swap screens, and the
  insets. Insets are applied once, as padding, so no screen can draw under the status or nav bar even
  if it forgets.
- `EntryScreen` - name and PIN, sign in or create. The words are the page's words.
- `RoomsScreen` - who is in the room, from `/state`, and the way in.
- Language and theme are the shell's, on the rooms screen: both languages at the call site
  (`root.t("عربي","English")`), and light/dark/phone-setting in `Palette`. A change rebuilds the current
  screen through `Screen.fresh()`, which is how a screen holding a live connection lets go of it first.
- `ClassroomScreen` - the bundled classroom engine in the app's chrome: its own header and back button,
  a WebView on `http://127.0.0.1:<port>/classroom.html` served from the APK, never the live page. The
  shell's language and theme are written into the engine's storage before it loads.
- `RoomScreen` - the room: the server-sent stream the page listens to (`/events`), messages drawn as
  bubbles, `/send` for writing. Nothing is stored on the phone; the server replays the last messages on
  join, so the app and the browser show the same conversation.

## What was checked, and how

- `/account` request and reply: read from `alhayat-room/server/room-server.js`. Fields `name`, `pin`,
  `mode`; replies `ok`/`token`/`name`, errors `bad_input`, `taken`, `no_account`, `wrong_pin`. The
  screen handles all five.
- `/state` reply shape `{count, people, history}` with `people[] = {id, name, since, pic}`; the stream's
  `hello` frame `{you, people, history}`, `message` frame `{id, from, text, at, clientId, pic}` and
  `presence` frame `{people, count}`; `/send` takes `{text, name, token, device}`. All read from the
  server, not guessed.
- The API base: the page computes `location.origin + "/room/hayat"` over https
  (`alhayat-room/app/app.js:427`), so the app's `ROOM_BASE` is the same host and path.

## Where it stands

- It compiles, installs and launches on a guest. Run 49790372040 on 37c6a52 - a commit that carries this
  package - with both jobs green: compile (including the classroom page fetched at build time) and smoke
  (the APK from the compile job, booted, installed, photographed). Artifacts
  `alhayat-room-buildcheck-37c6a52` and `alhayat-room-smoke-37c6a52`.
- The frames from that run: the entry screen with its own fields; the rooms screen reading "Hello smoke"
  and "Nobody in the room" - English because the guest's locale is English, which is the language switch
  doing its job; and the classroom painting the real engine inside the app's own "Lessons" header.
  `classroom-webview.txt` had no ERR_ or net:: failures, and the APK carried `assets/classroom.html`.
- Emulator only. Nothing here has run on a phone, with a thumb, on a real network, or through an update.
- Two launch-level defects were found by reading before anything ran, and fixed in 1cda67a: the root read
  its preferences before they existed (a null on the first frame, every launch), and the update check had
  no caller on this path. There may be more of that shape.

## What is still not proved

- The classroom engine has no interface language of its own. Checked against the live page
  (`https://alhayat-789.pages.dev/`, stamp `alhayat-web-2.7.7`, 896,057 bytes): zero occurrences of
  `ah.lang`, no language switch, and its `setLang`/`i18n` hits are CodeMirror's programming-language
  ones. The shell's switch therefore drives the shell; the lessons stay Arabic, and the classroom header
  says so in the shell's language. That is deliberate, not half-finished.
- Nothing has exercised self-update since the check moved off the page and into the app at launch.

## Screen share

It has never worked on Android, in any build, and the tree no longer pretends otherwise.

The page's share button calls `navigator.mediaDevices.getDisplayMedia` and then WebRTC, with signalling
over `/signal`. In an Android WebView that cannot succeed: the shell had no `WebChromeClient` and no
`onPermissionRequest`, so no permission was ever granted and no projection ever offered. The shell also
carried a recorder - `ScreenCapture.java`, MediaProjection into MediaRecorder, H.264 into an MP4 in the
cache - that nothing called: the page never called `startScreenCapture`, and the `__screenStarted` /
`__screenStopped` callbacks it fed are defined nowhere. It was dead code from an experiment, and it has
been removed (the service, its manifest entry, the bridge methods, the activity-result branch and the two
static callbacks), so nobody later reads the tree as "share exists, just unwired".

What the real feature costs, if it is ever built: a WebRTC library in the APK (`org.webrtc` or
`io.github.webrtc-sdk:android` - the dependencies block is empty today and the APK is 3.26 MB), a
capturer fed by MediaProjection, and interop with peer code that exists only on the web side. Recording
to a file and sharing the recording afterwards is a different feature wearing the same name.

## The server the screens talk to

The live one by default. `MainActivity` already handed a `base` string extra to `NativeRoot.setBase`
before this branch existed, guarded by `BuildConfig.DEBUG`, so only a debug build can be pointed at
another server - a shipped APK always talks to the live one. The harness starts the room server and
serves `/account`, `/send`, `/events` and `/state` at the root, which is what `base + "/account"` expects,
so a smoke run makes its account on the runner's own server and never on production.

## The classroom page

`build-apk.sh` fetches it at build time into `assets/classroom.html` and stops if the bytes do not carry
a classroom stamp. It is never copied from the tree: the tree copy is stamped 2.7.5 and the live page is
2.7.7, so a tree copy would ship a stale classroom inside a current app.

## Next

The chat proof, two clients on the room's own routes (the smoke's steps 4 and 5); then a phone, which
is the only thing that tests the install-over-an-existing-build path and the update cycle.
