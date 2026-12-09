# CORTEX v5.18 — Memory & Storage Management

## Added
- App/window-scoped volatile memory sessions with JSON-safe values, TTL expiry, LRU eviction, entry limits and byte limits.
- App-namespaced persistent JSON storage backed by same-origin `localStorage`.
- Per-app storage quota checks, namespace key enumeration, removal and clear operations.
- Memory and storage diagnostics exposed through `window.__omni.core.memory()` and `window.__omni.core.storage()`.
- Additional named runtime services `memory` and `storage` are passed to app renderers alongside the existing services, preserving existing service properties.
- Resource-scope cleanup automatically disposes volatile memory and storage sessions; persistent stored values remain until explicitly removed.

## Important limitations
- Memory Manager limits only CORTEX-managed cache entries; it cannot measure or cap each app's actual JavaScript heap.
- Storage uses same-origin `localStorage` with app-prefixed keys. This is API-level namespacing, not a security boundary against other same-origin scripts.
- Browser storage availability and quotas vary. Writes fail safely when storage is unavailable, serialization fails, or the configured app quota would be exceeded.
- The browser's own storage quota may be lower than the CORTEX per-app quota.

## Validation
- `node scripts/test-v518.mjs`
- v5.17 process tests and prior core/resource/kernel/security test suites
- `node --check` for all source JavaScript modules
- ZIP archive integrity check

## Build status
`public/app.js` must be regenerated using `npm ci` and `npm run build` when dependencies are available. Browser E2E and deployment checks remain required.
- Updated static asset query versions to `v=518` and advanced the checked-in service-worker cache stamp so clients do not reuse older cached shell assets.
