# Live web manifests

Every package build takes its web from the product's live site, never from an archive or a
handed-over bundle: the live site is the source of truth, and a package that trails the web is
the defect users report.

`tools/pull-live-web.sh <base-url> <dest> <manifest> --strict` pulls each listed path, fetching
`index.html` from the site root, and fails the build if any file is missing or empty.

| product | live base | version marker |
| --- | --- | --- |
| eon | https://aethon-eon.pages.dev | `VER='0.4x'` in eon.js |
| lucid | https://lucid-aethon.pages.dev | cache name in sw.js (`v41`) |
| cortex | https://cortex-datum.pages.dev | `<meta name="build">` in index.html (v26dfa7f at the time of writing) |

Packaging-only files are never in a manifest: EON's `native-shim.js` is the Capacitor bridge and
its `<script>` tag is added to index.html after the pull, so a pull can never overwrite it.

Before publishing, the build must fail when the pulled web is older than the version being
published.
