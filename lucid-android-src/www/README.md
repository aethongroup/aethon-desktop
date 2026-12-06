# lucid-android-src/www

This directory holds exactly one file that ships: `native.js`, the app-only bridge.

It is not the app's web. The app's web is `lucid-web`, copied into the APK's
`assets/public` by the payload build (`tools/release/make-payload.mjs` copies the web
tree and adds `native.js`), and then by the android workflow's `cp -a /tmp/wp
.../assets/public`. Everything else that used to sit here was a stale copy of the web
tree, which is how a plan pill and a token meter ended up in a directory nobody reads.

`capacitor.config.json` still says `webDir: "www"`, so a manual `npx cap copy` would put
this directory into the app and wipe the real web. Do not run it; the workflow does the
copy explicitly and checks the result.
