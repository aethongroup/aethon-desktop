# 2026-12-13 — the app's version comes from the page, so the page moves first

## The fact

An Al-Hayat Android build has no version of its own. `tools/apk-version.sh` reads
`alhayat-web-<major>.<minor>.<patch>` out of the page the APK wraps and derives
`versionCode = major*10000 + minor*100 + patch` from it. The run prints
`derived from the served page: versionName 2.7.5 versionCode 20705`, and the
release tag, the asset name and the update pointer all follow that number.

## The ordering it forces

**Web first, then app.** Android `2.7.6` needs web `2.7.6` to exist and to be
live at the site before the APK can be built, because the build fetches the page
from production and refuses a page whose sha256 is not the one the run was asked
for. A release that bumps only the app cannot happen: the run would read `2.7.5`
off the page, build a package stamped `2.7.5`, and either collide with the
published 2.7.5 or ship the wrong number.

So a version number is spent twice — once on the page, once on the package — and
both must say the same thing. That is deliberate: the number a phone compares is
the number inside the page it will run, not a number someone typed on a dispatch
form. The alternative was measured on 2026-12-12, when a 2.5 build sat on the
download page under a 2.6.14 installer.

## What follows in practice

- To cut Android `X`, first build and deploy web `X`. The page's stamp is the
  source; there is no path that sets the APK's version independently.
- A change that touches only the pipeline — a workflow, a guard, a publish step —
  is **not** a reason to cut a version. It changes no page bytes and no app
  bytes, so the only thing a cut would produce is a second package under a new
  number that is byte-identical to the last one except for its commit stamp and
  the signature over it. Measured on 2026-12-13: `d5ee63f3` (published 2.7.5) and
  the night's head differed only in `META-INF/MANIFEST.MF`, `CERT.SF`, `CERT.RSA`
  and `assets/build-identity.json`; `assets/app.html` and everything else were
  byte-identical.
- A release refused by the tag guard because the version already exists is
  therefore usually right twice: the version is taken, and there was nothing new
  to ship under it.

## Where this is enforced

- `tools/apk-version.sh` — refuses a page with no stamp rather than defaulting.
- the publish workflow's first step — hashes the served page and refuses unless
  it is the page the run was asked to wrap, then derives the version from it.
- `tools/release/tag-exact.sh` — a tag is not moved onto a later commit; a
  collision names the tag, the commit it carries and the fix, and does not blame
  the credential.

## Amendment, 2026-12-28: app source cuts, pipeline edits do not

This document excluded "a change that touches only this pipeline" from being a reason to cut a
version, because such a change produces a package byte-identical to the last one except for its
commit stamp and the signature over it. That exclusion is about the pipeline, and it was being read
as if it also covered the application's own source.

It does not. A change to the wrapper's source - `alhayat-android-src/**` and its siblings - is app
bytes: the package a phone installs is different, so the change has to reach a phone. Measured
2026-12-28: the fix that makes a class link's fragment reach the page (202e486b3) landed on main and
had nothing to start it, because the only thing that dispatched a cut was the page's deploy and the
fix touched no page file.

So:

- a change to app source is a reason to cut, and `alhayat-android-publish.yml` carries a push trigger
  on `alhayat-android-src/**` for exactly that;
- a change to the pipeline alone still cuts nothing;
- the version still comes from the page. A push carries no inputs, so the run resolves the page it
  wraps itself - the same fetch and the same hash a dispatch is checked against, one resolution
  rather than two - and if that page cannot be read the run stops with a sentence naming what it
  could not read. It never falls back to a remembered sha: a remembered sha is what produced the
  1.5.329 proof that was measuring an old feed.
