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
