# CORTEX v5.13 — Core Runtime Observability & App Failure Isolation

## Changes
- Added a dependency-free Core Runtime diagnostics module (`src/core.js`).
- Added bounded in-memory app lifecycle state and error history.
- Exposed read-only diagnostics at `window.__omni.core.diagnostics()`.
- App launch now validates the registry and renderer before creating a window.
- Renderer exceptions are isolated to the affected app window instead of aborting the shell startup or leaving an unhandled exception.
- App lifecycle events are emitted as `cortex:app-state`; runtime errors as `cortex:error`.
- Added a Node test covering lifecycle counters, invalid app IDs, error capture, bounded history, and reset behavior.

## Validation
- `node --check` passed for all JavaScript modules under `src/`.
- Core diagnostics tests passed with Node's built-in test assertions.
- Full browser E2E and production bundle rebuild remain unverified in this environment; do not treat them as passed.

## Compatibility
- Existing app render signatures and the public `openApp()` flow are preserved.
- Diagnostics are in-memory only and do not collect or transmit user content.
