# CORTEX v5.17 — Process Manager

## Added
- Cooperative process records for each app window, with stable process IDs.
- Lifecycle states: starting, running, background, suspended, crashed and terminated.
- State transition history with a bounded 120-entry audit trail.
- Per-process lifecycle hooks and state subscriptions with exception isolation.
- App-wide termination, process lookup, active-process listing and bounded pruning of terminal records.
- Process diagnostics exposed through `window.__omni.core.processes()` and related APIs.

## Integrated
- Each application window receives a process context as the fourth runtime service alongside resources, kernel and permissions.
- Window focus moves its process to running; minimizing moves it to background.
- Render failures mark the process crashed; closing a window or disposing its resource scope terminates it.

## Important limitation
This is cooperative lifecycle management inside the shared JavaScript realm. It does not pause JavaScript execution, create OS processes, enforce CPU/RAM quotas, or isolate app code. `suspend()` is a lifecycle signal and invokes an optional app hook; applications must cooperate.

## Validation
- `node scripts/test-v517.mjs`
- Previous v5.16, v5.15 and v5.14 test suites
- `node --check` on all source JavaScript modules
- ZIP archive integrity check

## Build status
`public/app.js` requires regeneration with `npm ci` and `npm run build` when dependencies are available. Browser E2E and native-shell tests remain required before deployment.
