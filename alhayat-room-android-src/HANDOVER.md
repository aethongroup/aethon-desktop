# Al-Hayat Room, one app (com.alhayat.room) — build handover

This branch is everything needed to build, sign and publish the app that carries the room and the
classroom in one package. Nothing here is live yet.

## Build

    cd alhayat-room-android-src
    AH_KEYSTORE_PATH=... AH_KEYSTORE_PASS=... AH_KEY_ALIAS=... AH_KEY_PASS=... ./build-apk.sh

`build-apk.sh` reads the version from the page's own `alhayat-web-<x.y.z>` stamp; a page without one
is refused rather than defaulted. It also refuses a page that names no room server or has lost the
credit line.

To rebuild the page itself from `page/` (the exact sources the shipped asset came from):

    python3 bundle-page.py --src page --out app/src/main/assets/app.html \
      --room-base https://alhayat-room.aethongroup.workers.dev/room/hayat --version 1.5.16

That reproduces `app/src/main/assets/app.html` byte for byte.

## The package as it stands

- applicationId `com.alhayat.room`
- versionName `1.5.16`, versionCode `10516` (derived: major*10000 + minor*100 + patch)
- asset `app/src/main/assets/app.html`, 3,372,124 bytes,
  sha256 `ca254924275231bcf7cc9e331231dbf8cea54cbfc735642a682d6b15047f42b0`
- injected constant `window.AH_ROOM_BASE="https://alhayat-room.aethongroup.workers.dev/room/hayat"`,
  read in app.js as `const ROOM = (window.AH_ROOM_BASE || LS.get("ah.room", ...))`
- `page/` is the deployed 1.5.16 page plus `patches/alhayat-app-update-and-entry-fix.patch`
  (the patch applies cleanly to the live page as served today)

## Signing

The shipped 1.5.12 APK is package `com.alhayat.room`, versionCode `10512`, signed by
`b1b8971f94a8aeb2fa5ed8004cb5546d9fdce26cea9be0243b72a3fdbf6f99cf`. 10516 installs over it only
with that same key. The keystore on the build box that produced 1.5.11 is a throwaway and cannot be
used for this.

## So it can update itself

The shell's updater (`Updater.java`) trusts one feed host: `alhayat-room.aethongroup.workers.dev`.
The page asks the shell to check `https://alhayat-room.aethongroup.workers.dev/version.json` and the
shell hands the answer back through `window.__upd`.

For an offer to be made, version.json must carry:

    { "version": "1.5.17", "versionName": "1.5.17", "versionCode": 10517,
      "apk": "https://.../AlHayat-Room-1.5.17.apk",
      "size": <bytes>, "sha256": "<64 hex>", "notes": { "ar": "...", "en": "..." } }

`apk` must answer HEAD with 2xx and a Content-Length equal to `size`. Without these fields the app
makes no offer at all (it fails closed). The shell verifies the sha256 as the bytes arrive, refuses a
package signed by a different key, and Android shows its own install screen.

## Release note, exact words

Arabic:
"النسخة دي تطبيق واحد: الغرفة والدروس جواه. لو لسه عندك تطبيق الفصل القديم (AlHayat 2.7.7) هيفضل تطبيق تاني على التليفون، فامسحه مرة واحدة بإيدك — دي حزمة تانية ومفتاح تاني، فمش هيتشال لوحده."

English:
"This is one app: the room and the lessons inside it. If you still have the old classroom app (AlHayat 2.7.7), it will stay as a second app on the phone, so uninstall it once by hand — it is a different package and a different signing key, so it cannot be replaced automatically."

The update clause covers `com.alhayat.room` only.

## Device pass, in order

1. install over 1.5.12 (same key, versionCode 10516 > 10512)
2. open with the network off: entry screen, then rooms list, a room, a lesson, the code runner
3. a room with chat and screen share on a network
4. a lesson run
5. one update applied over itself: publish 1.5.17 with the fields above and let the app offer it

## Open, not this branch's to decide

- The live page ships `APP_VERSION = "1.5.11"` under a `version.json` of 1.5.16, so the site shows a
  permanent update banner and settings reads 1.5.11. The bundled page reads its version from the
  stamp, so the package is not affected; the site needs the constant bumped in the same deploy.
- `alhayat-room/app` on `main` is behind what is deployed (day mode is live but not on main). This
  branch keeps the deployed page under `page/` rather than rewriting that tree.
