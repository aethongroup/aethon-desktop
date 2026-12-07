# Deployed baseline: the `sentrix` Worker script

This directory holds the exact JavaScript that Cloudflare runs for the public site
https://sentrix.aethongroup.workers.dev - not a rebuild of it.

## What this file is

- `worker.mjs` - the deployed script, byte for byte.
- Size: 979,227 bytes
- SHA-256: `f106c5859d58d37a4b996e10eacbfc307accb935e57a0d572000eb264bb253b3`
- Last line of the file is `//# sourceMappingURL=worker.js.map`. That map was uploaded with
  the deploy and is not stored here, so the file is complete but its source map is missing.

## Where it came from

- Worker name: `sentrix`
- Cloudflare account id: `958e5017e0e74e6858938ea978382ae9`
- workers.dev subdomain: `aethongroup`
- Worker last modified: 2026-12-07T11:16:27.252203Z
- Fetched: 2026-12-07, via the Workers Scripts API
  (`GET /accounts/<account>/workers/scripts/sentrix`), which returns the script body as
  multipart form data; the `worker.js` part was extracted and hashed as above. The multipart
  download was 979,411 bytes; the script part inside it is 979,227 bytes.

## Bindings on the live script

Read from `GET /accounts/<account>/workers/scripts/sentrix/settings`:

- `DB` - D1 database `6387d9dc-030b-4c83-9710-f569bef8ffc3`
- `GH_TOKEN`, `MAIL_FROM`, `RESEND_API_KEY`, `SENTRIX_API_KEY`, `SENTRIX_ENC_KEY` - secret text
  bindings. Only the names are recorded here; the values are not in this repository and must not be.
- Compatibility date 2026-11-20, no flags.

## Why a bundle is committed instead of source

The source project that produced it (`sentrix-engine`: wrangler.toml with
`main = "dist/worker.mjs"`, bundled by `scripts/build-worker.mjs`) is not in any repository.
The newest copy available when this baseline was committed is dated 2026-12-02 and rebuilds to
754,726 bytes - 224,501 bytes smaller than what is live - so it is not the source of this
artifact and must not be deployed as if it were.

This file exists so the running artifact can be diffed and rolled back to, and so the next
deploy can be compared against what is actually serving. It is an esbuild bundle: readable, but
not the original modules.

## What this baseline contains, and what it does not

- It contains the old console, the one with the 98-language list (`const WL=`), the blocked
  `translate.google.com` widget and its `onerror` that deletes `sx-tl` and sets `dir=ltr`, and
  `const V='sentrix-shell-v2'` in the embedded service worker (fixed cache name, cache-first for
  `/`, `/i18n/` not excluded).
- It does not contain language packs, the `/i18n/<locale>.json` route, or the `PACKS` picker.
  Those exist only in `sentrix-desk-src/public/index.html` and have never been served.
