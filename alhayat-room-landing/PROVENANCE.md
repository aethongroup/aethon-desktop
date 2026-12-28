# The Al-Hayat Room landing page, adopted

This file is the source of the page at https://alhayat-room.pages.dev/. Until 2026-12-28 it existed only
as a deployment on that Pages project: the project is real, it is listed by the account's own
`/pages/projects`, and nothing in any tree we hold named it. The deploy audit caught it as the one row
that was new and anonymous, and it stayed on that list from 2026-12-26 because a deployment with no
commit behind it is a live surface nobody can account for.

Adopted, not rewritten. The bytes below are the bytes the host was serving when it was taken.

| | |
|---|---|
| source | `https://alhayat-room.pages.dev/` |
| taken | 2026-12-28T19:09:49Z, with a cache-buster |
| size | 4,194 bytes |
| sha256 | `b7000e07c6a817dd18c22a1ac6ffd41d78369ac20c375d7acc027d4675692007` |

What it is: one page for one app. It fetches `https://datum-dl.pages.dev/versions.json`, picks the row for
the visitor's platform, and links each row through the `/gh` route so the address a person sees is never
GitHub. It names no other product and brands nothing beyond the app's own name.

What changed by adopting it: the page now deploys from a commit. `alhayat-room-landing-deploy.yml`
uploads this directory with `--commit-hash "$GITHUB_SHA"`, so the deployment names what built it, and the
step after the upload reads the served page back and compares its digest to this file. From here the
file is the source of truth: an edit that is not in this tree is not deployed, and a deployment that does
not match these bytes fails its own run.
