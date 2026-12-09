# CORTEX v5.14 — Resource Lifecycle Manager

## Added
- App-scoped resource scopes exposed to every app renderer as `context.resources`.
- `context.onCleanup(fn)` for registering teardown work without coupling apps to the window manager.
- Managed timeout/interval helpers, event-listener registration, and deterministic cleanup.
- Resource diagnostics for active scopes, timers, listeners, cleanup callbacks, recovery handlers, and browser heap data when supported.
- Optional app recovery handlers through `window.__omni.core.registerAppRecovery()` and `recoverApp()`.

## Integrated
- Each app window receives a dedicated resource scope.
- Closing a window disposes its timers, listeners, and registered cleanup callbacks.
- A renderer failure disposes its scope immediately.
- Existing apps remain compatible; resource tracking is opt-in.

## Validation
- `node scripts/test-v514.mjs`
- `node --check` on all source JavaScript modules
- ZIP archive integrity check

## Build status
The production bundle is not regenerated in this environment because the local `esbuild` dependency is unavailable. Run `npm ci` followed by `npm run build` before deployment. The included `public/app.js` is therefore the previous built bundle; the new v5.14 behavior is in source.
