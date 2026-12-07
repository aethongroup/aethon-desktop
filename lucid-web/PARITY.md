# Web parity: every screen on the site, and whether the app carries it

The rule, from the user: the app must carry everything the web version has. Not most of it - all of
it. Where a screen works offline it is packaged; where it cannot, it loads the live one instead of
disappearing. Anything that cannot exist on a phone is listed here with its reason rather than
dropped quietly.

How this is checked: the app's bundled web tree is compared to the served tree file by file
(`tools/release/tree-parity.mjs`, run inside every desktop and Android build, which fails the build
when they differ). On 1.9.41 the APK's `assets/public` holds 233 files and the deployed tree holds
233, with no file present in one and absent from the other.

## Screens

| Screen | Web | App (1.9.41) | How it is carried |
| --- | --- | --- | --- |
| Chat thread: messages, code blocks, suggestions, jump-to-bottom | yes | yes | same `app.js` |
| Composer: text, attachments, web-search chip, send, mic | yes | yes | same `app.js` |
| Sidebar: chat list, search, folders, new chat, export all, import all | yes | yes | same `app.js` |
| Settings - General: name, theme, font, interface language, reply language | yes | yes | same `app.js` |
| Settings - Appearance: accent, animation grid, preview | yes | yes | same `app.js` |
| Settings - Data: export, import, token estimate | yes | yes (export may not reach storage - see D) | same `app.js` |
| Settings - Device | yes | yes | `lucid-device.js` |
| Settings - About: version, privacy, download | yes | yes | same `app.js` |
| Voice call: orb, level, state, transcript, mute, end, AR/EN control | yes | yes | same `app.js`, `RECORD_AUDIO` in the shipped manifest |
| Canvas sheet: files, preview, edit with undo | yes | yes | same `app.js` |
| Terminal sheet: live preview, log, input, stop | yes | yes | same `app.js` |
| Splash and opening animation | yes | yes | `aethon-splash.js`, `lucid-open.js` |
| Account sheet (optional sign-in) | yes | renders, calls may fail - see B | `aethon-auth.js` |
| Toasts, offline banner | yes | yes | same `app.js` |
| Update prompt (service worker) | yes | registers; shell is local files anyway | `sw.js` |
| Install prompt (About) | yes | not applicable | `hidden` by default; the browser event never fires in a WebView |

## The diff, with reasons

**A. Install prompt.** Web-only by nature: it is driven by the browser's
`beforeinstallprompt`, which no WebView raises. The button is `hidden` in the markup and stays
hidden. Nothing is missing from the app; there is nothing to install into.

**B. Account sign-in - a real gap.** `aethon-auth.js` prefers a native bridge,
`window.AethonAuthNative`, so its calls to `datumhq.pages.dev` do not depend on CORS from the app's
own origin. That bridge lives in `lucid-android-src/www/native.js` and is **not in the shipped
APK**: `assets/public` holds the payload's 233 files with no `native.js`, and the packaged
`index.html` does not reference it. So in the app the sheet renders but its requests fall back to
plain `fetch` from the app origin, which the auth host does not allow. Unverified on a device, and
the fix is to package the bridge (or inject it) and register it before `aethon-auth.js` runs.

**C. File exports and share links.** Chat export, canvas save and the share action use a `blob:`
URL with `a.download`. A WebView does not download `blob:` URLs by default, so an export started
in the app probably writes nothing. Unverified without a device. The fix is a native save/share path
in `native.js` rather than a browser download.

**D. Data tab export/import.** Same mechanism as C for export; import uses a file input, which the
system picker serves.

**E. Speech output.** The call speaks through the server's `/api/tts` into an `<audio>` element,
which a WebView plays once the call has started from a tap. The native `speechSynthesis` fallback is
unverified on Android's WebView; if the server path fails there, the reply is silent with a toast
instead of falling back.

**F. Microphone.** `RECORD_AUDIO` is in the shipped APK's manifest (checked out of the APK, not the
source tree), and Capacitor grants the WebView's permission request. Not verified on a device.

## What this means

Screens: no screen exists on the web and not in the app. The differences are capabilities inside a
WebView, and of those only B and C look broken rather than merely unverified.
