# The DATUM TV Android lane: what it is for, and what was decided

Written 2026-12-19, before any of it exists, so the decisions survive the context they were made in.

## Why there is a lane to build at all

The published DATUM TV APK (1.0.4, datum-tv-android-v1.0.4, 296,040 bytes) was made by hand on 2026-12-16.
Measured from its own bytes on 2026-12-19:

- `tools/release/apk-has-updater.sh` answers COULD-NOT-RUN: it carries no updater code of any kind
  (none of LucidUpdatePlugin, SelfUpdater, com.datum.alhayat.Updater or com.aethon.nur.Updater in any dex),
  "so no tap in it could ever move the version".
- `tools/release/apk-identity-schema.py` answers FIELD-MISSING: no product, no build, no commit, no payload.
- Its contents are a WebView shell and the site: AndroidManifest.xml, two drawables, resources.arsc, then
  assets/www/{index.html, app.js, app.css, build.json, version.json, data/catalogue.json, vendor/hls.min.js}.
- It is v1-signed, META-INF/DATUMTV.RSA, certificate CN=DATUM, OU=DATUM TV, O=DATUM, L=Cairo, C=EG, valid to
  2054, SHA-256 A2:3D:21:03:0A:D9:F7:69:E0:1A:8F:4E:55:E5:08:2E:1A:91:F6:9E:2F:39:F1:22:73:D8:06:94:E4:52:D3:5E.

An app that cannot update itself from inside fails the one rule every product here has to meet.

## Decisions taken 2026-12-19, by main, with the reasons

1. **The 1.0.4 signing key is lost, and 1.0.5 is the first build of a new key.** The vault holds an entry named
   "DATUM TV APK signing keystore (this lane)", but that entry is not the key that signed 1.0.4 - the two
   certificates differ (4D:06:C5:5F:... against A2:3D:21:03:...). A keystore named for the product is not the
   keystore that signed the product. The cost of being wrong is one uninstall of a three-day-old app on one
   phone; the cost of chasing it is a permission request to the user to resolve a contradiction in our own
   bookkeeping. So: new key, **stored in the vault under a name that states the certificate fingerprint it
   produces**, and 1.0.5 installs beside 1.0.4 rather than over it. The user hears one uninstall line when it
   ships, and that from then on the app updates itself.
2. **The shell is CORTEX's, cut down.** Copy cortex-android-src and keep MainActivity, BrowserActivity, Updater,
   UpdateBridge, AfterUpdateReceiver - nothing else. No notifications, no flavours, no splash of our own. The
   updater is the one component that can brick a phone or lie about being current, and it is already measured on
   a phone and in the gate; less code is not worth an ungated updater.
3. **The identity document goes where the schema says, not where 1.0.4 put it.** Five fields, at the path
   tools/release/APK-IDENTITY-SCHEMA.md names. The lane refuses assets/www/version.json as an identity carrier,
   so nobody reintroduces the old shape.
4. **The updater reads the route that already exists**: https://aethon-dl.aethongroup.workers.dev/version/datum-tv/android
   (the feed already routes datum-tv-android-v tags). No new route is invented.
5. **The lane is not done until a phone with 1.0.4 on it finds 1.0.5 and replaces itself.** Everything before
   that frame is preparation, however green it looks.

## What the site half already does (done 2026-12-19)

datum-tv/web is declared in tools/release/products.json (identity_tree datum-tv/web, web.build on the page's
meta tag, id_def 2). The page carries `<meta name="build">`, version.json carries the id and the definition, and
the live site serves build v9d5d24b. The deploy runs tools/release/web-bytes-guard.sh datum-tv, which refuses
different bytes under an unchanged label and now also handles the bootstrap (a site that names no build at all
is given one rather than blocked).

## Order of work

1. The shell project with the site bundled and the identity document written from the tree.
2. The updater pointed at the route above.
3. The lane: build, gate on the emulator, sign with the new vault key, publish, feed row.
4. The update proof: install 1.0.4, let it find 1.0.5, watch it replace itself.
