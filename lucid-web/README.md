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

## Deploying: the tree must be at or after a1da145

A deploy assembled from an older working copy silently reverts whatever landed after it. The last
fix that must not be lost is commit `a1da145` (build v764): the call language is detected per
sentence, the manual pick sticks, and a message too short to tell gets a question instead of a
guess, and the Arabizi guard that reads Latin-letter Arabic as Arabic. Before you deploy, `git log --oneline -1` in this directory must show `a1da145` or a
commit after it, and the page must answer `v772` or higher in `<meta name="build">`. If it does
not, you are about to publish the older behaviour - rebuild from main first.

## The two files a rebuild from the site loses

`_worker.js` and `_headers` are config. The site never serves them as files, so a deploy assembled
from the site's own file list drops both, and the result looks fine until you use it: `/api/chat`
answers 405, `/api/health` returns the app shell, and every `/dl/<os>` link serves HTML instead of
redirecting to datum-dl. That shipped on 2026-12-06.

Do not build the deploy zip by hand. Use the build step, which refuses a zip that cannot work:

    node tools/release/site-zip.mjs --web lucid-web --out /tmp/lucid-site.zip

and prove the result from outside the site:

    node tools/release/verify-site.mjs --url https://lucid-aethon.pages.dev --web lucid-web

`.github/workflows/lucid-site-guard.yml` runs both on every push that touches this tree, so a
deployment missing the worker turns the workflow red instead of going unnoticed.
