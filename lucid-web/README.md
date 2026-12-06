# LUCID web build source

This directory is the source of the LUCID web build, and therefore of the web tree inside every
payload (`tools/release/make-payload.mjs --web lucid-web`). The build id lives in `sw.js`
(`const C = "v73g"`) and is read from there, never typed in.

Why it is here: until this commit the live site's source existed only in the build agent's working
copy and in the deployed zip. The desktop workflows take their web bytes from the payload, and the
android workflow takes them from the payload too, so nothing else in this repo was the source - a
reset of the working copy would have lost the app's own source while the deployed copy kept
serving. `lucid-android-src/www` is the android project's bundled copy and is refreshed from the
payload at build time; it is not the source.

Build and ship: `make-payload.mjs` from this directory, then the web zip (this directory, zipped at
its root) is deployed to the `lucid-aethon` Pages project.
