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

## 2026-12-27 - the one change made in this tree, and why the hash moved

The owner's rule: no privacy or terms text inside any program, the pages stay online. The footer line that
carried الخصوصية and الشروط beside the name and the credit is removed from this copy, and the two dead
localisation calls that pointed at the removed nodes went with it. Nothing else in the page changed; the
build stamp is still `alhayat-web-2.7.14`.

WHY IT IS HERE AND NOT IN bench-alhayat, WHICH IS WHERE THIS PAGE COMES FROM. Re-vendoring means building that
repository and copying its `site/index.html`, and that would bring every change made there since 7313c2c into
an APK nobody reviewed for them. A one-line removal recorded as a one-line removal is the smaller risk, and it
is written down rather than absorbed into a new hash. The next real re-vendor has to make the same removal in
`bench-alhayat` or this row comes back with it.

- bytes: 923342, sha256 in `classroom.html.sha256` beside this file
