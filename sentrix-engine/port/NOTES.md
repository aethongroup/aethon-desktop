# Porting the new console into the deployed Worker bundle

The deployed script is one esbuild bundle with the console inlined as a template literal
(`var console_default = ` + backtick). `build-port.py` replaces that literal, the service worker
literal and the CSP in `../deployed/worker.mjs`, and writes `/tmp/ported2.mjs`.

## THE RULE (this one cost a live page for 50 seconds)

Any inline script in the console means a hash in the CSP, and both must come from the same bytes.
A pinned hash that a person updates is a deploy waiting to break. The builder hashes every
executable inline script in every page the worker can serve (the console and `GET_PAGE`), emits
`script-src` from those hashes, and fails the build if the policy and the pages disagree in either
direction. Language packs ride as `<script type="application/json" id="sx-packs">` - a data block,
not executed, so it needs no hash.

A byte check cannot see this class of failure: the served HTML was correct and the page ran none of
its JavaScript. The gate that decides success is a real browser asserting a select element exists,
a language can be chosen and survives a reload, and the console log holds no CSP violation.

## What is proven about the swap

- The console region is bytes 192,353-351,933 of the baseline (159,579 chars). Find it by its
  declaration, not by `<!doctype html>`: the bundle has three doctype-bearing literals (the console,
  `var GET_PAGE` at 17,366 chars, and a 1,038-char error page).
- Re-inserting the same bytes reproduces the bundle byte for byte.
- Replacing it moves nothing outside the region: prefix and suffix hashes unchanged.
- The edited bundle parses (`node --check`) and serves the new console at `/`.

## Deployed

2026-12-07T12:21:26Z: 1,090,157 bytes, SHA-256 93881060849156fb52348c1812b70dad068acc56c919579580f235b97bb45377,
cache name sentrix-shell-cc96c0ea (derived from the served console bytes). Verified live twice, 6s
apart, identical bytes; browser gate passed with German chosen and surviving a reload, caches
holding only sentrix-shell-cc96c0ea, and zero CSP violations. `deployed/worker.mjs` is these bytes.

## Where the files live (2026-12-07)

`../deployed/worker.mjs` is the bundle that is actually serving. `port/worker.ported.mjs` is the
output of `build-port.py` - the console with 100 language packs and the login screen - and it is
NOT deployed. They sat in each other's places once: the ported output was committed over the
baseline at `deployed/worker.mjs` while the older console kept serving, so anyone deploying that
path would have shipped the port as a side effect of an unrelated change.

`tools/release/console-drift.mjs` reads the live script from the Cloudflare API and fails if
`deployed/worker.mjs` is not byte-for-byte what is serving. Run it before any console deploy:

    CF_API_TOKEN=... node tools/release/console-drift.mjs sentrix-engine/deployed/worker.mjs
