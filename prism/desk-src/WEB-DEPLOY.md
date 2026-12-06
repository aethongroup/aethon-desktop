# PRISM web deploy

`app/` in this directory is the source of the live web app at https://prism-axd.pages.dev.
It is deployed as-is; there is no build step and no second copy.

Deploy (Cloudflare Pages project `prism`, account `958e5017e0e74e6858938ea978382ae9`):

    CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=958e5017e0e74e6858938ea978382ae9 \
      npx --yes wrangler@3 pages deploy prism/desk-src/app \
      --project-name prism --branch main --commit-dirty=true

`app/_worker.js` serves `/api/health` as `{"ok":true,"service":"prism","build":"<service worker cache name>"}`.
The build id comes from `CACHE` in `app/sw.js`, so bump that name to change the reported build.

After every deploy:
1. `curl -s https://prism-axd.pages.dev/api/health` must answer JSON with `ok: true`.
2. `curl -s https://prism-axd.pages.dev/ | md5sum` must match `md5sum app/index.html`.

Do not deploy from the served file list of the live site: `_worker.js` and `_headers` are configuration
and are never served as files, so a deploy built that way silently drops the health route.
