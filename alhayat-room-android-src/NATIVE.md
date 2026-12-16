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

- It has never been compiled. No javac and no Android SDK in this sandbox; brace and paren balance was
  the only mechanical check, which proves nothing about types.
- It has never run. No emulator, no `/dev/kvm`.
- No screenshot, so nothing is known about how it looks.
- The native shell is bilingual and has its own light/dark switch, but the *classroom* content is the
  bundled engine, so its language and theme are the engine's own, not the shell's. Making one switch
  drive both is not done.
- The classroom is not in the app yet. It needs the classroom page bundled beside the room page and a
  screen that hosts it inside the app's chrome - that is the next slice, and it is the agreed shape:
  own opening screen and navigation, bundled engine, nothing opened from the live page.
- Sharing the screen and the classroom are not built. `RoomsScreen` shows presence, `RoomScreen` does
  text, and neither pretends to be more.

## Next

Screen share, the classroom, the language switch, the theme switch, then a CI build that produces an
APK anyone can look at.
