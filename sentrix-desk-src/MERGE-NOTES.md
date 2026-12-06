# Merge notes: his sentrix zip (2.2.0) into our live Sentrix source

Source zip: sentrix-source-da5d8811.zip, 89 files, package.json 2.2.0, "Sentrix automation engine, server edition".
Live side: gate-sentrix-desk-215 / sentrix-desk-src, the desktop tree that ships as Sentrix Desktop (was 2.1.5 in package.json, 2.1.6 in the release workflow).

## Done in this tree
- Every file that exists only in his zip is in, unchanged: deploy/ (Docker, Caddy, install/update/restore/auto-update, sentrix.service, env examples), tests/ with the mocks (fakesmtp, fakedns, mockllm, mockidp), scripts/ (backup, bump-version, check-deploy, release-notes), .github/ (ci, release, issue and PR templates, dependabot), Dockerfile, .dockerignore, .editorconfig, .gitattributes, .env.example, .gitignore, README.md, DEPLOY.md, RELEASING.md, SECURITY.md, CONTRIBUTING.md, and src/qr.js.
- server.js replaced with his: 128 lines newer than ours, only 7 lines were ours alone and each is an older form of a line he rewrote. It now requires ./src/qr and serves the 2FA QR from it. All 14 of its local requires resolve here.
- src/accounts.js, src/api.js, src/engine.js, src/scheduler.js, src/sso.js, src/templates.js, src/tenants.js replaced with his (small diffs, his ahead).
- package.json: version 2.2.0, his description, engines and scripts (start, test, bump, release:notes), our electron-builder build block and main.js entry kept.
- CHANGELOG.md: his 2.2.0 block above our 2.1.6 dots entry; everything below is ours and unchanged.

## Kept from live, never to be dropped
main.js, shell.js, preload-update.js, titlebar.html, titlebar-preload.js, updater.js, icon.icns/.ico/.png, public/ota.js, src/auth.js, src/index.js, src/ratelimit.js, src/server.js, src/server-multi.js, src/ui/.

## public/index.html: merged, not replaced
Ours (446 lines) and his (357) are diverged copies of the same console. Ours is the newer one: the light/dark theme, the brand block and embedded icon, the sign-in link flow, signup/forgot/verify, the workspace picker, Secrets, Users, Data, the Company login screen and the machine-translation layer. His console is older but carries three things ours did not: the announcement banner read from /status, the operator's announcement editor in the Platform tab, and the SCIM card on the Company login screen.
So ours is the base and his three additions are appended to it as wrappers over the existing views, which leaves our views untouched:
- sxAnn() reads /status and draws the banner, on load and every 60s;
- VIEWS.Platform is wrapped to append the announcement editor;
- VIEWS['Company login'] is wrapped to append the SCIM card.
Checked after the merge: all five inline script blocks parse; the server starts, runs its migrations and serves the console; /api/scim answers, PUT /api/platform/announcement takes a message and /status returns it, so the banner has something to draw; /metrics stays 404 without SENTRIX_METRICS_TOKEN. The console screenshot at 1280x900 is console-merged.png.

## Still to do before this ships
- His test suite (tests/run.py) has not been run against this tree yet.
- Nothing here has been built into a desktop installer or published. The version is 2.2.0 in package.json.
