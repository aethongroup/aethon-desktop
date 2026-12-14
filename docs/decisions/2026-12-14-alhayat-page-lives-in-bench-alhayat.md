# The Al-Hayat page lives in aethongroup/bench-alhayat, not in aethon-desktop

Decided by measurement, 2026-12-14, after a run lost an hour to not knowing it.

`alhayat-android-publish.yml` checks out `aethongroup/bench-alhayat` at `main`, sparse paths `site/`,
`tools/` and `build.mjs`, into `site-src`. That checkout is the page the APK wraps, and `site/version.json`
is the file the feed and the app's version both come from. Nothing about the page lives in
aethon-desktop: a change there does not reach the site, and a search of this repository for the page's
version finds the workflow that reads it and never the thing it reads.

The consequence for a cut, which is why this is written down: **web first, then app.** The publish
workflow takes no version - it takes `page_sha`, the sha256 of the live page, and refuses a page that does
not hash to it, so an APK cannot carry a version that disagrees with the page inside it
(`docs/decisions/2026-12-13-app-version-comes-from-the-page.md`). A new app version therefore requires, in
order: bump `site/version.json` in bench-alhayat, deploy the site, read the live page back and take its
sha256, dispatch `alhayat-android-publish.yml` with that digest, then prove the package installs over the
previous one (same signer certificate).

The APK carries the updater's guard as of aethon-desktop commit 6fb2feb99, which stopped checking the shape
of the download address and started checking where the feed came from and whether the bytes match. A build
cut before that commit ships the old guard.
