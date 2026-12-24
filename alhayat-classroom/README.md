# The classroom page

The page a student reads lessons on, inside the Al-Hayat Room phone app.

`index.html` is the source of record. It was taken from `https://alhayat-789.pages.dev/` on
2026-12-24 at 03:03 EET: 903,277 bytes, sha256
`a5586fde74121d7d8ebf36efa41186af69a8ac006b888e5606a4ccd3f3dc96db`, stamped `alhayat-web-2.7.14`.
Those are the exact bytes the 1.5.167 APK carries as `assets/classroom.html`.

## What this file is, honestly

It is a snapshot of a generated artifact, not the generator. Its own first line says it is built by
`build.mjs` from `src/index.html`, `src/app.js`, `src/vendor.js` and `src/detect.js` - and that source
is not in this repository, and no repository in this org holds it.

So: this snapshot is the source of record until the generator and its `src/` arrive, and a build that
would overwrite it must first be reconciled with it. Changes to this page are commits here, reviewed
like any other change, and deployed from here - not uploaded to the host by hand.

## Why it matters

Until this file existed, the phone's only lesson surface was a page fetched at build time from an
ad-hoc Pages project. That is why a change made to the room page reaches the web immediately and the
desktop at its next cut, and never reaches the phone: it is a product boundary, not a version lag.
