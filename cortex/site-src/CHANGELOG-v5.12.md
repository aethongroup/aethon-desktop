# CORTEX v5.12 — Offline & Cache Reliability

## Changes
- Cache keys now ignore query-string version parameters, so pre-cached `/app.js` and `/app.css` remain available when the HTML requests `/app.js?v=512` and `/app.css?v=512`.
- Navigation requests retain an offline shell fallback.
- Missing uncached assets now return HTTP 503 instead of incorrectly returning `index.html` with an asset URL.
- Cache updates are awaited and stored under canonical same-origin paths.
- Service-worker activation only removes prior `cortex-*` caches, leaving unrelated applications' caches untouched.
- Range requests and cross-origin requests are left to the browser/network.
- Updated application asset versions to `512`.

## Validation
- `node --check` passed for every JavaScript module under `src/`.
- `node --check` passed for `src/sw.js`, `src/main.js`, and `public/aethon-auth.js`.
- Full bundle rebuild and browser E2E were not run in this environment: the uploaded `node_modules` tree is incomplete (`esbuild` package files are absent), and dependency installation did not complete.

## Notes
- No application feature modules were rewritten; this release is a targeted reliability patch.
