# LUCID desktop (Electron 31)

Real desktop app: UI bundled in `www/`, loaded with `loadFile` (file://), no remote start URL.
App name LUCID, appId com.aethon.lucid, version 1.3.0. Icons in `build/` from the orb mark.

## Build (run on the matching OS, or a CI runner)
    npm install
    npm run dist:win     # Windows NSIS installer, x64   -> dist/LUCID Setup 1.3.0.exe
    npm run dist:mac     # macOS dmg, arm64 + x64       -> dist/LUCID-1.3.0*.dmg   (build on macOS)
    npm run dist:linux   # AppImage (optional)
Windows can be built from Linux with wine installed; the dmg needs macOS. Unsigned by default
(set CSC_LINK / CSC_KEY_PASSWORD, and APPLE_ID vars for notarisation, if signing is wanted).
Run for development: `npm start`.

## How it works
- `main.js`: window titled LUCID, menu (New chat, Settings, theme, zoom, fullscreen, Help), tray on Windows/Linux (close hides to tray, Quit in tray menu), single instance, external links open in the system browser.
- `www/native.js`: shared shell layer. On desktop it rewrites `/api/*` to https://lucid-aethon.pages.dev (sent as text/plain, so no CORS preflight; streaming unchanged).
- Offline outbox: same code as Android (`app.js` enqueue/flushQueue). History, settings and queue are in localStorage in the app's userData folder; a message written offline shows a "sends when online" chip and is answered when the network returns, also after a restart.
- Sign-in: `aethon-auth.js` uses `aethonDesktop.beginAuth()` (preload + IPC). A window opens the AETHON page with return=lucid://auth, main catches the lucid://auth?code=... redirect, and the code is exchanged through the main process (no CORS).
- Download HTML / ZIP use Electron's normal save flow.

## Verified / not verified
Verified on real Electron 31 (Linux, xvfb): loads file://, bridge present, online reply streamed from the API, offline send queued with chip, queue survives reload, flush after network returns.
Not verified: Windows/macOS packaging and install, tray on Windows, menu on macOS, sign-in return (needs a real sign-in; same open question as Android), download save dialog.
