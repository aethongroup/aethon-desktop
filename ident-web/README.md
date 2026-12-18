# ident-web

The IDENT console as a static tree: the same page the Worker answers `/` with, plus the small piece of origin
it needs to sign in, in the shape FORGE, EON, LUCID and PRISM already publish.

## Why this tree exists

The console at https://sentrix.aethongroup.workers.dev is served by a Cloudflare Worker. That makes it a real
browser surface and not a web *build*: there was no tree to zip, no `version.json` anywhere in IDENT's trees,
and no `ident-web-v*` release, so the download page could not carry a web row for IDENT and the router could
not resolve `/version/ident/web`. Zipping the page as it was served would have installed a console that loads
and cannot sign in - a download button that answers 404 with a 200.

So the tree is generated from the console rather than copied from it, and it ships the origin it is missing:

| file | where it comes from |
| --- | --- |
| `index.html` | `ident-console/src/063-console_default.mjs`, the page the Worker serves, byte for byte, plus the two edits below |
| `manifest.webmanifest`, `icon-*.png`, `apple-touch-icon.png` | the Worker's own `113-MANIFEST.mjs` and `111-ICONS.mjs` |
| `sw.js` | generated here: a static-host service worker whose cache name carries the build id |
| `version.json` | generated here: product, the product version from `sentrix-desk-src/package.json`, the build id |
| `config.js` | hand-written: the API base, empty meaning this origin |
| `_worker.js` | hand-written: the same-origin proxy, so `/api/*`, `/logout`, `/connect`, `/auth/*` and `/c/*` are this origin's requests |
| `_headers` | hand-written: cache rules for the two files that must never be cached |

`node ident-web/build.mjs` writes the generated files; `node ident-web/build.mjs --check` fails when the
committed tree is not what the console at HEAD produces, so a page change that forgets to rebuild is a red
run rather than a site that disagrees with its own source. The hand-written files are left alone by both.

## The two edits the page gets

1. `<meta name="build">` is rewritten from the console's own id (`ident-console/<commit>/<hash>`, which says
   nothing about this tree's bytes) to this tree's build id - the stamp every web tree in this repository
   carries, and the value `tools/release/web-tree-stamp.mjs` reads back.
2. A script in `<head>` installs `window.IDENT_API_BASE` before the app runs, and sends every root-relative
   request through it. Empty is the normal case and means "this origin"; see `config.js`.

## The API base

`config.js` holds `window.IDENT_API_BASE`. Empty means this origin, which is how the tree is meant to be
served: `_worker.js` forwards the console's API paths to the Worker, so the page and its API are one origin,
the Worker's `Set-Cookie` is a first-party cookie, and an OAuth callback returns to this origin instead of
leaving it. `env.IDENT_API_UPSTREAM` overrides the upstream Worker at deploy time, and `?api=<origin>` overrides
the client side for one load and is remembered.

What a remote base cannot do today, because it is the thing that would be discovered later: the console Worker
sends no CORS headers and sets its cookie `SameSite=Lax`, so a tree served from another origin can load and
cannot sign in or redeem. A remote base is for a Worker that allows the origin - a second deployment of this
tree, or one that has learned CORS - never a way to skip `_worker.js`.

## Build id

`node ident-web/build.mjs` stages the web files it generates and derives their ID with the same
`tools/release/build-id.py ident --from-tree` command used by the deploy guard. It hashes the tracked
paths and uses the version in `sentrix-desk-src/package.json`. It writes one ID to the service worker
cache name, page meta tag and version document. No ID is copied from the previous build.

```sh
node ident-web/build.mjs
node tools/release/build-phone-page.mjs
node ident-web/build.mjs --check
node tools/release/web-tree-stamp.mjs --tree ident-web
```

Run `--check` to verify without changing the checkout. If a generator adds a new file, add the file to
git, then rerun the build so it and the deploy derive from the same tracked paths. A new local version
document has no deployment attribution; the deploy writes its own source commit and time.

## Publishing

The web row is a release, not a deploy. The artifact is built from a list of what ships, deterministically, so
the same tree always produces the same bytes:

```
python3 tools/release/ident-web-zip.py --tree ident-web --out /tmp/ident-artifact
GITHUB_TOKEN=... node tools/release/publish-web-release.mjs --product ident \
  --build <id> --server <server id> --version <product version> \
  --zip /tmp/ident-artifact/ident-v<id>-web.zip
```

That creates `ident-web-v<id>-s<server>` and lets the router resolve `/version/ident/web`. Publish with
`--publish-only`, then `--verify-only` after the download feed has been regenerated from the new tag;
`/latest` is answered from static rules generated from that feed and cannot name a tag before it exists.

The zip does not carry `build.mjs` or this file: they are the tree's tooling and documentation, not part of
what a person installs, and they are excluded from the build id for the same reason.
