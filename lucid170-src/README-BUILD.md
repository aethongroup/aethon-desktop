# LUCID — Android app (Capacitor 6)

Real installable app, not a site wrapper: the whole UI ships inside the APK and is
served from `https://localhost` by the WebView asset loader. There is **no `server`
block in `capacitor.config.json`** and no remote start URL — the app opens with the
network off.

| | |
|---|---|
| App ID | `com.aethon.lucid` |
| App name | LUCID |
| Web assets | `www/` → `android/app/src/main/assets/public/` (by `cap sync`) |
| API host | `https://lucid-aethon.pages.dev` (one constant, `www/native.js`) |
| Deep link | `lucid://auth?code=…` (sign-in return) |
| min / target SDK | 22 / 34 |

## Build

```bash
npm install
npx cap sync android          # copies www/ into the Android project
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

Requirements: Node 18+, JDK 17, Android SDK platform 34 + build-tools. The Gradle
wrapper is included (`android/gradlew`), so no separate Gradle install is needed.

Release build (signed):

```bash
keytool -genkey -v -keystore lucid-release.jks -keyalg RSA -keysize 2048 \
        -validity 10000 -alias lucid
# android/keystore.properties
#   storeFile=../lucid-release.jks
#   storePassword=…
#   keyAlias=lucid
#   keyPassword=…
cd android && ./gradlew assembleRelease
```

Then `apksigner` (or Android Studio → Generate Signed Bundle/APK). The unsigned
release APK lands in `android/app/build/outputs/apk/release/`.

`versionCode` / `versionName` live in `android/app/build.gradle`.

## What is native and what is web

Everything visual is the same LUCID web UI. `www/native.js` is the only native
layer; it is loaded before `aethon-auth.js` and `app.js` and does nothing on the
plain web build (`window.LucidNative.isNative === false`).

1. **API calls.** The UI calls `/api/chat`, `/api/image`, `/api/vision`, `/api/stt`,
   `/api/tts`, `/api/search` with relative URLs. In the app they are rewritten to
   the API host. They are sent as `text/plain` on purpose: that is a CORS-safelisted
   content type, so the WebView sends no preflight, and the worker parses the body
   with `req.json()` regardless of content-type. Streaming still works
   (`fetch` → `res.body.getReader()`), so replies stream token by token.
2. **Offline outbox.** A message written with no network is kept in the chat with a
   "sends when online" chip (`app.js` → `enqueue()`), persisted in the same
   `lucid.v1` store as everything else, and answered by `flushQueue()` when the
   network returns: on the `online` event, on the native `networkStatusChange`, on
   app resume (`appStateChange` re-reads the real network state), and 1.4 s after
   boot. A request that dies mid-flight is converted into a queued message too.
3. **Local storage.** Chat history, settings and the outbox live in `localStorage`
   in the WebView (persistent, survives restarts). They are also mirrored to native
   `Preferences` (`lucid.v1.mirror`) on every save, and restored if the WebView
   store is ever cleared.
4. **Sign-in.** `aethon-auth.js` talks to `window.AethonAuthNative`:
   `Browser.open()` (Chrome Custom Tabs) → AETHON sign-in page →
   `lucid://auth?code=…` → Android intent → `appUrlOpen` → `AethonAuth.finish(code)`
   → one-time code exchanged over `CapacitorHttp` (native request, no CORS).
   Nothing in LUCID is gated on sign-in.
5. **Chrome.** Status bar follows the theme (light/dark). Android back closes a
   sheet, then the sidebar, then minimises the app. No service worker is registered
   inside the app (assets are already local).

## Regenerate icons and splash

```bash
python3 tools/make-icons.py
```

Reads `www/icon-1024.png` and writes every `mipmap-*` launcher icon (48→192 px,
adaptive foreground 108→432 px, round, Play Store 512) and the splash screens
(portrait and landscape, all densities) on the brand background `#06060D`.

## Airplane-mode test (what to check on the emulator)

1. Install, launch with the network **off**: the app opens, the orb splash plays,
   the home screen renders, and the offline banner is visible.
2. Send a message: the bubble shows the "sends when online" chip, no spinner, no
   error, and the send button returns to normal.
3. Kill the app, relaunch still offline: the chat and the queued message are still
   there.
4. Turn the network on with the app open: the queued message is answered.
5. Background the app, turn the network on, bring it back: same result.
6. With the network on, send a normal message: the reply streams in.
7. Rotate, and check the status bar in light theme (Settings → Theme → Light).

## Known limits

- **Download HTML / Download ZIP** in the builder artifact card do nothing inside a
  WebView (no `DownloadListener`). Needs a native file layer; on the follow-up list.
  "Get link" works: it produces the normal `https://lucid-aethon.pages.dev/viewer.html#d=…`
  link, which anyone can open.
- **Sign-in return** relies on the AETHON sign-in page accepting a non-http
  `return=lucid://auth`. If the server sanitises that value, the app gets no code.
  The app handles the deep link correctly (verified with a simulated intent); the
  server side of that redirect has not been verified end to end. Nothing in LUCID
  is gated on sign-in, so this cannot block the app.
- **Voice/TTS**: audio playback inside the WebView after a user tap has not been
  verified on a real device.
