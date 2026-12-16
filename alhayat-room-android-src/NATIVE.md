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

## What is NOT checked

- It has never been compiled. Two green runs exist and neither one is this code: 49786137959 (compile)
  and 49787498487 (compile + a smoke job that booted a guest and photographed screens) both ran on main
  at b6b6f4e and e43164d, and main does not contain this package at all - at those commits
  `com/datum/alhayat/` holds six files and no `nativeui`, and `build-apk.sh` has no classroom fetch.
  Checked through the GitHub contents API, not assumed. So those greens are greens for the shell as it
  shipped, and the frames from that smoke run are of the shell, not of these screens.
- It has never been *run*. No emulator here and no `/dev/kvm`. Two launch-level defects were found by
  reading, not running, and fixed in 1cda67a: the root read its preferences before they existed (a null
  on the first frame, every launch), and the update check had no caller on this path. There may be more
  of that shape; the emulator smoke run is the first real test.

- No screenshot, so nothing is known about how it looks.
- The native shell is bilingual and has its own light/dark switch, but the *classroom* content is the
  bundled engine, so its language and theme are the engine's own, not the shell's. Making one switch
  drive both is not done.
- The classroom engine has no interface language of its own. Checked against the live page
  (`https://alhayat-789.pages.dev/`, stamp `alhayat-web-2.7.7`, 896,057 bytes): zero occurrences of
  `ah.lang`, no language switch, and its `setLang`/`i18n` hits are CodeMirror's programming-language
  ones. The shell writes `ah.lang`, `ah.theme` and `ah.dir` before the engine loads, and the engine
  reads none of them - so the switch drives the native screens and not the classroom. Making the
  classroom bilingual means adding English strings to the classroom page, which is work on that
  surface, not on the shell; it is not done and not claimed.
- Sharing the screen and the classroom are not built. `RoomsScreen` shows presence, `RoomScreen` does
  text, and neither pretends to be more.

## The classroom page

`build-apk.sh` fetches it at build time into `assets/classroom.html` and stops if the bytes do not carry
a classroom stamp. It is never copied from the tree: the tree copy is stamped 2.7.5 and the live page is
2.7.7, so a tree copy would ship a stale classroom inside a current app.

## Next

Screen share; then proving the classroom handshake against the engine rather than assuming it; then a
CI build that produces an APK anyone can look at.
