# CORTEX v5.25 — App Marketplace Architecture

## Added
- Local marketplace submission workflow for existing Developer Studio projects.
- Manifest validation before a project can be submitted.
- Local review queue with approve/reject decisions and bounded review notes.
- Approved listing catalog persisted in the existing local store.
- Marketplace package-record install/uninstall integration with Package Manager.
- Local 1–5 star ratings and aggregate rating diagnostics.
- New CORTEX App Marketplace application and `window.__omni.core.marketplace` API.
- Bounded marketplace event history, submission count, and review count.

## Important scope boundaries
- Marketplace state is local to this browser/device; no remote publisher accounts, server, moderation team, payments, or cross-device sync exist.
- Installing a marketplace listing currently installs package metadata only. It does not download source files, verify publisher signatures, or execute third-party code.
- The listing is based on a Developer Studio manifest; the current Developer Studio does not bundle application source files.
- Ratings are local and unauthenticated, so they are prototype data, not trustworthy public reviews.

## Validation
- `node scripts/test-v525.mjs`
- Regression tests v5.24 through v5.13
- `node --check` for all `src/*.js`, `src/apps/*.js`, and the v5.25 test.
- ZIP integrity check.

## Build status
Production bundle regeneration and browser E2E remain pending. Run `npm ci` and `npm run build` when dependencies are available.
