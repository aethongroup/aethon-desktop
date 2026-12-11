# FERRY by DATUM

Move files between a phone and any computer over the phone's own hotspot. No internet, no
account, no cable, and nothing to install on the other side: it opens a page in a browser.

The phone is the server. It runs an HTTP engine on the hotspot interface and shows an address and
a QR code. Whatever the other machine is - an old Windows laptop, a Mac, a Linux box, another
phone - it opens that address and drops files into it, or pulls the files the phone is offering.

```
phone  ─────────  hotspot  ─────────▶  any browser
       serves page + engine            no app, no account, no internet
```

## Where it runs

| Surface | What it is | How to start |
| --- | --- | --- |
| Web (the page) | the product itself, served by the engine | open the address the engine prints |
| Desktop | the same page in a window, with the same engine | `cd desktop && npm install && npm start` |
| Android | the same page in a WebView, engine in a foreground service | `cd android && VC=1 VN=$(cat ../VERSION) ./build.sh` |
| Terminal | the engine alone, no window | `node engine/node/ferry-server.js --port 8080` |

## Layout

```
page/                 the product: one page, no framework, no build step, no external request
  index.html          markup, opening screen, address card, three panes
  ferry.js            uploads, downloads, resume, queue, i18n, theme  (ES5 on purpose)
  qr.js               QR encoder, written here so the page needs no CDN
  ferry.css           glass surfaces, light and dark, safe areas
  i18n/<code>.json    one pack per language, with a _meta block saying where it came from
  privacy.html  terms.html  privacy.ar.html  terms.ar.html
engine/node/          the engine for desktop, terminal and the web surface (zero dependencies)
android/              the Android app: same protocol in Java, page from assets/
desktop/              the Electron shell: title bar, window buttons, native file picker
tools/                stamp-build.mjs (version from content), i18n.mjs (packs + gate)
tests/                transfer-test.mjs (protocol and bytes), page-test.mjs (real Chrome)
PROTOCOL.md           the wire contract both engines implement
```

## Version

There is no hand-bumped number. `node tools/stamp-build.mjs` hashes the whole product and writes
`VERSION` plus the `<meta name="build">` stamp in the page. `--verify` fails if a file changed
without re-stamping. The Android app reports the same id from `assets/VERSION`.

## Tests

```
node tools/stamp-build.mjs
node tests/transfer-test.mjs --size-mb 2048        # 2 GiB both ways, resume, cancel, Range, RSS
node tests/transfer-test.mjs --engine java         # the Android engine, on a plain JVM
node tests/page-test.mjs                           # real Chrome, offline, screenshots
```

`tests/transfer-report.json` and `tests/page-report.json` are the last measured runs, written by
the tests themselves.

## The page's two rules

1. **It works with no internet.** Every byte it needs ships with it. The page test fails the run
   if a single request leaves the engine's own origin.
2. **It works on the worst browser in the room.** Plain ES5, XMLHttpRequest, no fetch, no
   promises in the app path, no framework. An old laptop on a hotspot is the target device, not
   an edge case.

## What is not done

- The APK builds and signs here (`android/build.sh`, JDK 17 + build-tools 34 + platform 34) and
  the packaged app was launched from `dist/linux-unpacked` with the engine serving the page out of
  `resources/ferry`. No real phone has run it, so "survives the screen going off" is designed for
  (foreground service, partial wake lock, wifi lock) but not measured on hardware.
- The desktop installer that exists is the Linux AppImage
  (`dist/FERRY-<content id>-linux-x86_64.AppImage`, ~108 MB). No macOS build exists - that needs a
  Mac - and no Windows build was attempted because this host has no wine.
- The 98 language packs are machine output, marked as such in each file's `_meta`. They are gated
  for key coverage, script and placeholders, not read by a native speaker.
