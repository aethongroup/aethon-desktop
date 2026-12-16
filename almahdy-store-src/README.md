# المهدي — yard app

Source for the «المهدي» building-materials yard app: the web app that is served
at https://almahdy-store.pages.dev/ and the Android wrapper that opens it as an
app.

Private repository. It holds source only.

## What is where

| Path | What it is |
| --- | --- |
| `index.src.html` | The whole web app: markup, styles, client logic, in Egyptian Arabic. |
| `worker.src.js` | The Cloudflare Worker: auth, state, operations, the paper reader endpoints. |
| `core.js` | Code shared by the page and the worker, pasted in at build time where `//@@CORE@@` sits. |
| `sw.src.js` | Service worker source. |
| `build.py` | The build. Takes the build stamp as its argument. |
| `deploy.sh` | Deploy to Cloudflare Pages and verify what the edge serves. |
| `fonts/`, `tess/` | The Arabic webfont, and the in-browser OCR engine with its Arabic model. |
| `harness/` | Headless test harness that drives the real app against a mock backend. |
| `tools/refresh-almahdy-get.sh` | Keeps the APK copy on https://almahdy-get.pages.dev/ current with the feed row for this app. Runs hourly from a wake; its header carries the schedule and the rule that a copy must never be stale. |
| `design/` | Design and icon experiments. |
| `docs/STATE.md` | Running notes: what was changed, what broke, what is next. |
| `android-src/` | The Android project: WebView shell, updater, splash, and the device gate scripts. |
| `.github/workflows/apk.yml` | Builds the APK from this repository alone. |

## Build and deploy the web app

```
python3 build.py T194        # writes index.html, _worker.js, sw.js, version.json
sh deploy.sh                 # uploads /tmp/dist and verifies the served bytes
```

`deploy.sh` refuses to finish unless the page the edge serves carries the new
build stamp and matches the md5 of the file just built, and unless `/api/users`
answers 200 and `/api/state` answers 401. The deploy token is not in this
repository; it lives in the vault and is read from a private file at deploy
time.

## Build the Android app

Locally: JDK 17, the Android SDK, and ImageMagick.

```
bash android-src/gate/mark.sh icon-512.png android-src/app/src/main/res 83 288
cd android-src && ./gradlew assembleDebug
```

Or run the `Al-Mahdi APK from this repository` workflow, which does the same on
a runner and uploads the APK. It builds a debug APK: a signed release needs the
app's own keystore, which is not here and must never be committed. The package
id `com.aethon.almahdy` is fixed for life, because Android can only update an
installed app with the same id and the same key.

## No real yard data in here

This repository is the code, not the ledger. It carries no customer names, no
worker names, no phone numbers, no sales and no day totals; all of that lives in
the app's own storage. The built-in demo state uses placeholder names
(المدير، عامل ١، عامل ٢، عميل تجريبي).

The paper fixtures and test photos that earlier runs used carried names from the
yard, so they are not tracked (see `.gitignore`). Generate your own if you want
to run `harness/cold.mjs`; it takes the fixture path as its first argument.

The AI prompts in `worker.src.js` never receive real pages from this
repository: they receive whatever the running app sends at the time.
