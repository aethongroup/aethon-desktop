# CORTEX v5.24 — App Runtime & Sandbox

## Added
- App Runtime application for launching developer HTML projects in a dedicated sandboxed iframe.
- Runtime payload validation using the existing strict app manifest validator and a 256 KiB source limit.
- Opaque-origin iframe isolation (`sandbox="allow-scripts"` without `allow-same-origin`).
- Restrictive iframe Content Security Policy: no network connections, forms, plugins, object content, or external resources by default.
- Narrow MessageChannel bridge for app-scoped key/value storage, namespaced events, and bounded diagnostic logging.
- Runtime session listing, stop-one/stop-all controls, lifecycle events, and diagnostics.
- Runtime APIs exposed under `window.__omni.core`.

## Security boundaries
- This is a browser iframe sandbox, not an OS process or a formally verified security boundary.
- Inline JavaScript is allowed for the app preview; network access and external scripts are blocked by the iframe CSP.
- The bridge only exposes app-scoped storage and namespaced events. It does not expose parent DOM, arbitrary host functions, filesystem, or privileged permissions.
- App code is supplied as HTML source in the Runtime UI; Developer Studio project manifests still do not contain or install source files.
- Storage remains browser localStorage managed by the existing developer SDK; it is not encrypted.

## Validation
- `node scripts/test-v524.mjs`
- Regression tests v5.23 through v5.13
- Syntax checks for all `src/*.js`, test scripts, and `public/sw.js`
- ZIP integrity check

## Build status
Production bundle regeneration and browser E2E remain pending. Run `npm ci` and `npm run build` when dependencies are available.
