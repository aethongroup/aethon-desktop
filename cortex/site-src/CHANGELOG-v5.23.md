# CORTEX v5.23 — Developer Platform

## Added
- Developer Studio app for creating and managing local app-project manifests.
- Strict manifest validation for app IDs, names, semantic versions, entry paths and allowlisted permissions.
- Local project registry with bounded capacity and bounded event history.
- Export and validation of portable `.cortex-app.json` project descriptors.
- Developer SDK facade with app-scoped key/value storage and namespaced custom events.
- Developer diagnostics and host API exposure under `window.__omni.core`.

## Security and scope
- The platform stores project metadata and does not evaluate, import, download or execute project source code.
- SDK storage is namespaced by app ID but remains browser localStorage; it is not a secure sandbox or encrypted vault.
- Declared permissions are validated metadata only. Runtime permission enforcement and a full developer build/debug pipeline are future work.

## Validation
- `node scripts/test-v523.mjs`
- Regression tests v5.21 through v5.13.
- Syntax checks for all `src/*.js` and `public/sw.js`.
- ZIP integrity check.

## Build status
Production bundle regeneration and browser E2E remain pending. Run `npm ci` and `npm run build` when dependencies are available.
