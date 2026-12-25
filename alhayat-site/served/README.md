# The page alhayat.pages.dev is serving, kept here because nothing else has it

On 2026-12-25 the deployment audit found the `alhayat` Cloudflare Pages project serving a deployment that names no
commit. The records, read from the deployment list:

    dde7a089-966e-4697-9fba-2488958bf706  2026-12-24T20:25:01Z  ad_hoc  branch=main  commit=NONE  dirty=yes  msg=""
    521116c6-3c69-441d-b6fd-f8bce444d184  2026-12-24T20:23:46Z  ad_hoc  branch=main  commit=NONE  dirty=yes  msg=""
    b83d6c40-db82-4e55-a95b-45cd56810dee  2026-12-24T20:16:36Z  ad_hoc  branch=main  commit=NONE  dirty=yes  msg=""
    8d9b312c-56d2-4e71-9973-9b8b5c3894d4  2026-12-24T19:59:07Z  ad_hoc  branch=main  commit=NONE  dirty=yes  msg=""

Four uploads from a working tree in twenty-six minutes, and the site has served the last of them since. No file of
this size (150,461 bytes) exists anywhere in this repository, so the served page corresponds to no committed file:
it exists only in the form it was uploaded in.

This file is that form, byte for byte, fetched from https://alhayat.pages.dev/ on 2026-12-25 at 05:35 UTC:

    sha256 61e3a713032705be…  (full digest in served.sha256)
    150,461 bytes

It is here so that a deploy cannot destroy the only copy of the page the site hands over. It is NOT the source: no
build in this repository produces it. The next step is to diff it against the tree's own alhayat page, decide which
one ships, and make the build produce the one that does - then deploy from a committed tree so the project has a
commit again.
