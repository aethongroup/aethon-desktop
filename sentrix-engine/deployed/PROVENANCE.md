# Deployed baseline: the `sentrix` Worker script

This directory holds the JavaScript that Cloudflare runs for the public site
https://sentrix.aethongroup.workers.dev - not a rebuild of it. A snapshot job rewrites the file whenever
production moves, so the note describes whatever is here now, not only the first file it described.

## What this file is

<!-- measured:begin -->
<!-- Written by tools/release/sentrix-site/provenance-block.mjs --write, in the job that writes the file.
     Do not edit by hand: the gate provenance-block.mjs --check fails when this block and the file
     disagree. Everything outside these markers is written by a person and is never touched here. -->
- File: `sentrix-engine/deployed/worker.mjs`
- Size: 6398515 bytes
- SHA-256: `5bfd4d7a8575ddae3dbf32a39eb0d29a44eee83d7abd841bc6b61eb7583961a7`
- Block written at: 2026-12-20T14:19:38Z
<!-- measured:end -->

- `worker.mjs` - the deployed script, byte for byte.
- Last line of the file is `//# sourceMappingURL=worker.js.map`. That map was uploaded with the deploy
  and is not stored here, so the file is complete but its source map is missing.

## How this note stays honest

Two people write this file and they own different things. The block above the fold is written by
`tools/release/sentrix-site/provenance-block.mjs --write`, in the same job and the same commit that writes
`worker.mjs`, and it holds only facts about those bytes. Everything outside the markers is a person's, and
that tool never touches it. The gate is `provenance-block.mjs --check`, which fails when the block and the
file disagree, so a note that stopped describing the file turns the tree red instead of quietly reading as
authoritative.

It was not always like this. Until 2026-12-17 the size and hash were hand-written: the note said 979,227
bytes and sha256 `f106c58...` while the file was 6,416,172 bytes, because the job had rewritten the file
many times and nothing had ever rewritten the note. A record with no way to know whether it still describes
the thing is worse than no record, because it is read as one.

## Where it came from

- Worker name: `sentrix`
- Cloudflare account id: `958e5017e0e74e6858938ea978382ae9`
- workers.dev subdomain: `aethongroup`
- Read through the Workers Scripts API (`GET /accounts/<account>/workers/scripts/sentrix`), which returns
  the script body as multipart form data; the `worker.js` part is what is written here. The Worker's own
  modified time and the time of each read are in the block above and are not repeated, because a second
  copy of a fact is a second thing to drift.

## Bindings on the live script

Read on 2026-12-07 from `GET /accounts/<account>/workers/scripts/sentrix/settings`. The snapshot job
re-reads the script and not its settings, so this is a dated observation and not a claim about today:

- `DB` - D1 database `6387d9dc-030b-4c83-9710-f569bef8ffc3`
- `GH_TOKEN`, `MAIL_FROM`, `RESEND_API_KEY`, `SENTRIX_API_KEY`, `SENTRIX_ENC_KEY` - secret text
  bindings. Only the names are recorded here; the values are not in this repository and must not be.
- Compatibility date 2026-11-20, no flags.

## Why a bundle is committed instead of source

The source project that produced it (`sentrix-engine`: wrangler.toml with `main = "dist/worker.mjs"`,
bundled by `scripts/build-worker.mjs`) is not in any repository. On 2026-12-07 the newest copy available
was dated 2026-12-02 and rebuilt 224,501 bytes smaller than what was live, so it was not the source of the
live artifact and must not be deployed as if it were. That reasoning is why the file is committed at all,
and it does not depend on which build is live today.

This file exists so the running artifact can be diffed and rolled back to, and so the next deploy can be
compared against what is actually serving. It is an esbuild bundle: readable, but not the original modules.

## What the 2026-12-07 baseline contained, and what it did not

A description of that build, kept because it is what the diff is against:

- It contained the old console, the one with the 98-language list (`const WL=`), the blocked
  `translate.google.com` widget and its `onerror` that deletes `sx-tl` and sets `dir=ltr`, and
  `const V='sentrix-shell-v2'` in the embedded service worker (fixed cache name, cache-first for `/`,
  `/i18n/` not excluded).
- It did not contain language packs, the `/i18n/<locale>.json` route, or the `PACKS` picker. Those exist
  only in `sentrix-desk-src/public/index.html` and had never been served at that point.

Nothing here claims what the current build contains. The block above says which bytes are here; what they
do is a question for the code, not for this note.
