# The page inside the APK is a snapshot, so a page patch needs the bundle step

`alhayat-room-android-src/app/src/main/assets/app.html` is a *built* file: it is the page composed from
`alhayat-room/app/` by `bundle-page.py` and committed as a snapshot. An APK built straight from the tree packs
whatever snapshot is committed, not the page the tree currently describes.

So any patch that touches `alhayat-room/app/*.js`, `styles.css` or `i18n.js` and then runs `assembleDebug` ships the
OLD page in a new package - and every check that looks at the build passes, because the build is fine and the page is
simply last month's. Measured 2026-12-26 on the file-share patch: the Java half was in the dex and the share arrow
was nowhere, because `assets/app.html` had not been regenerated.

The build therefore runs, in this order, every time:

    cd alhayat-room-android-src
    python3 bundle-page.py --src ../alhayat-room/app --out app/src/main/assets/app.html \
      --room-base https://alhayat-room.aethongroup.workers.dev/room/hayat --version <the version this build names>
    ./gradlew -PahVersionName=<version> -PahVersionCode=<code> :app:assembleDebug

and then reads the packaged page back OUT OF THE APK - `zipfile` on `assets/app.html`, grep for a string the patch
added - because the only thing that proves the package carries the page is the package. A build that skipped the
bundle step carries no such string and fails there instead of shipping quietly.

`bundle-page.py` also writes `content.js` (the course) beside the page; it is loaded at runtime, so it travels with
the package too.

This is the same shape as the other defect this lane keeps meeting: the artifact and the thing that describes it are
produced by two different steps, and only one of them was run.
