# Al-Hayat shells: APK and Windows exe

One app, one URL, one account. Both shells load the deployed app; nothing is bundled inside them, so an update shipped to the site reaches every phone and every PC without a new binary. That is the same rule as the in-app update: the version changes inside the program.

- URL: `https://alhayat-room.aethongroup.workers.dev`
- Room endpoint: `https://alhayat-room.aethongroup.workers.dev/room/main`
- Identity: the app's own account (name + PIN, token kept on the device). The shell must not add a second login of its own.

## Android shell (APK)

Recommended: a Trusted Web Activity, not a WebView. Reason, stated plainly because it decides the whole design: **Android WebView does not implement `getDisplayMedia`**, so screen sharing inside a WebView would have to be rebuilt natively with MediaProjection and a bridge, which is a second implementation of the thing that already works. Chrome for Android does implement it, including the system consent dialog, so a TWA gets real screen sharing and a real mic prompt with no native media code at all.

Build (bubblewrap):

```
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://alhayat-room.aethongroup.workers.dev/manifest.webmanifest
# packageId: com.alhayat.room   appName: الحياة   display: standalone
bubblewrap build          # produces app-release-signed.apk
```

What it must set:
- `packageId` as above, `host` = the workers.dev host, `startUrl` = `/`, `display` = `standalone`, `orientation` = `portrait`.
- Digital Asset Links at `https://alhayat-room.aethongroup.workers.dev/.well-known/assetlinks.json` with the signing key's SHA-256 fingerprint, or the APK opens with a browser bar.

  **There is no release key yet, so this cannot be finished today.** Order of work: the lane generates and stores the release key first, then its SHA-256 fingerprint goes into assetlinks.json, then the APK is built with that key. Until a key exists, do not spend time on the deep link: the app works as a normal installed site (open the URL, add to home screen) and the room works with the in-app code, so the TWA is an optimisation, not the path.
- Manifest permissions: `android.permission.INTERNET` only. `RECORD_AUDIO` is **not** the shell's to declare in a TWA: the mic permission belongs to Chrome, which asks at the first unmute. Declaring it in the shell would be a permission the app never uses.

If the lane is told to build a WebView shell instead, then it must do all of this or screen share does not work:
- `RECORD_AUDIO` in the manifest, requested at runtime at the first unmute.
- `WebChromeClient.onPermissionRequest` granting `RESOURCE_AUDIO_CAPTURE` only after `requestPermissions` returns granted.
- Screen sharing: `MediaProjectionManager.createScreenCaptureIntent()` on **every** share start (the consent is per session, it cannot be remembered), then a native capture piped into the page through a JS bridge, because `getDisplayMedia` is absent in WebView. Treat this as a separate, larger job.

## Windows shell (exe)

Recommended: Electron, because `getDisplayMedia` and `getUserMedia` both exist there and the OS picker is the real one.

```
npm init -y && npm i -D electron electron-builder
npx electron-builder --win nsis        # produces the installer and the portable exe
```

What it must set in `main.js`:
- `new BrowserWindow({ width: 1280, height: 860, title: "الحياة", autoHideMenuBar: true, webPreferences: { contextIsolation: true } })`
- `win.loadURL("https://alhayat-room.aethongroup.workers.dev")`
- `session.setPermissionRequestHandler` allowing `media` only (mic), denying everything else, so no dialog of ours stands in for the OS.
- `session.setDisplayMediaRequestHandler` so the screen picker is the Windows one; do not draw a source list ourselves.
- Window title stays الحياة; the ministry line lives inside the app, not in the shell.
- No updater of its own: the app updates itself from the site. If the lane wants an installer update too, that is `electron-updater` pointed at the release feed, and it must not fight the in-app update.

## What each lane must prove before handing back

1. The app opens from the URL with no browser bar and the title الحياة.
2. A new account is created, the app is closed and reopened, and the account is still signed in with the same progress.
3. The same account signs in on the other platform and shows the same progress.
4. Screen share on Android shows the system consent dialog on the second start as well as the first; cancelling it leaves the room working and says why.
5. Mic: first unmute shows the OS prompt; denying it keeps the room usable and the app says the voice is off.
6. Nothing in either shell asks for a permission the app does not use at that moment.
7. The same account signs in on the other platform and the Progress screen shows the same lessons and exercises - the check that matters most, because it is the promise he made to the students.

## Known gaps in the app that the shells will hit

- The room identity still comes from the typed name in the deployed build; the account version is in this bundle and must be deployed first.
- `assetlinks.json` does not exist yet for the TWA.
