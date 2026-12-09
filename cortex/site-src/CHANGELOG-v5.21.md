# CORTEX v5.21 — Network & Connectivity Manager

## Added
- Unified browser connectivity diagnostics: online/offline state, connection effective type, estimated downlink/RTT and data-saver hint when exposed by the browser.
- Online/offline and connection-change event tracking with bounded history.
- Bounded in-memory deferred task queue with duplicate protection, retry-attempt limits, cancellation and explicit flush.
- Network Manager app with live status, queue controls and recent event history.
- Public API: `window.__omni.core.network()`, `flushNetworkQueue()`, `enqueueNetworkJob(id, callback, options)` and `cancelNetworkJob(id)`.

## Safety and limitations
- Uses browser connectivity signals only; it does not claim end-to-end internet reachability or perform a speed test.
- Queue callbacks are memory-only and are lost on reload/close. No credentials or request bodies are persisted.
- Retry jobs must be idempotent; the manager cannot guarantee exactly-once delivery if a remote operation succeeds but its response is lost.
- Does not intercept arbitrary fetch calls or bypass browser/network permissions.

## Validation
- `node scripts/test-v521.mjs`
- Prior v5.20 through v5.13 regression suites.
- JavaScript syntax checks and ZIP integrity.

## Build status
Regenerate `public/app.js` with `npm ci` and `npm run build` when dependencies are available. Browser E2E and deployment checks remain required.
