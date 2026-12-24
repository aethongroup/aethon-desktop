# classroom.html, vendored

This is the classroom page the Al-Hayat apps pack as `classroom.html`. It used to be fetched at build time
from `https://alhayat-789.pages.dev/` - the retired classroom host - which meant a product build depended on a
retired app being published, and on 2026-12-24 closing that host broke both the desktop and the APK builds.

Where it comes from: `aethongroup/bench-alhayat`, `site/index.html`, built by that repository's own
`node build.mjs`. This copy is that file at the commit that rotated the room constant:

- source file: `site/index.html` in `aethongroup/bench-alhayat`, commit 7313c2c
- bytes: 904,027, sha256 in `classroom.html.sha256` beside this file
- build stamp: `alhayat-web-2.7.14`
- room constant: `alhayat-server-v2`, rotated from `alhayat-server-v1` on 2026-12-24; that is the only
  difference from the copy inside Al-Hayat Room 1.5.174

To refresh: build that repository and copy `site/index.html` here, then update this note and the hash.
Nothing fetches this file from a host any more; `tools/release/product-hosts.json` no longer names
`alhayat-room-classroom`.
