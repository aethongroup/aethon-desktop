# CORTEX v5.15 — Kernel Runtime & Event Fabric

## Added
- Lightweight kernel runtime sessions for each app window.
- Namespaced app-to-app events, preventing accidental cross-app topic collisions.
- Runtime state tracking and kernel diagnostics exposed through `window.__omni.core.kernel()`.
- App-scoped subscriptions and cleanup callbacks tied to the Resource Manager.
- Listener isolation: a failing subscriber cannot interrupt other subscribers.
- A bounded per-session subscription count (64) and normalized event names.

## Integrated
- Every opened app window receives `context.kernel`.
- Window focus, render failure, and close are reflected in kernel runtime state/lifecycle.
- Kernel sessions are disposed with their owning resource scope.
- Existing app render signatures remain compatible; the additional context property is optional.

## Security boundary
The kernel event fabric is lifecycle coordination within the same JavaScript realm. It is not a sandbox and does not isolate malicious app code or replace browser/native permission enforcement.

## Validation
- `node scripts/test-v515.mjs`
- `node scripts/test-v514.mjs`
- `node --check` on source JavaScript modules
- ZIP archive integrity check

## Build status
`public/app.js` is not regenerated in this environment because the local `esbuild` dependency is unavailable. Run `npm ci` and `npm run build`, then perform browser smoke tests before deployment.
