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

## The rest of the deployed tree

The page is not one file: it loads two siblings, and they are only on the host too.

    config.js            607 bytes   application/javascript   (window.ALH_CONFIG: supabase url, the PUBLISHABLE anon
                                                                key the file's own comment says is meant to be public,
                                                                and the two Stripe prices the page shows)
    pro.js             3,423 bytes   application/javascript   (Alhayat Plus: magic-link sign-in, subscription state,
                                                                progress sync, Stripe checkout)
    apple-touch-icon.png  23,916 bytes   image/png

All three fetched from https://alhayat.pages.dev/ at 2026-12-25T05:37Z. Nothing in them is a secret by the file's
own statement - the anon key is the publishable one and is served to every visitor - but the Stripe secret key and
the Supabase service key are explicitly NOT here and must never be added.

The catch-all is why this matters: a path that does not exist answers the page itself with HTTP 200, so "I fetched
config.js and got 200" proves nothing unless the content type and the bytes say it is javascript. They do for all
three.
