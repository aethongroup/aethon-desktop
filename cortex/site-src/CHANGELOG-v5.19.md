# CORTEX v5.19 — System Recovery & Backup

## Added
- Recovery Manager with bounded restore-point history persisted in same-origin localStorage.
- Restore-point creation, listing, validation, retrieval and deletion.
- Portable JSON backup export/import with format versioning and FNV-1a integrity checks.
- Strict JSON-safe snapshot handling and a 2 MiB payload ceiling.
- Window-layout snapshot and restore helpers with app allow-list validation and geometry bounds.
- Recovery diagnostics exposed through `window.__omni.core.recovery()` and recovery operations exposed through the core API.
- Static asset query versions advanced to v=519.

## Important limitations
- The checksum detects accidental corruption; it is not a cryptographic signature and does not protect against a malicious same-origin script.
- Restore points use localStorage and are subject to browser quota, user clearing and device/browser boundaries.
- Window restoration restores app IDs and basic geometry only. It does not restore arbitrary app internals, credentials, open web sessions or unsaved private content.
- Backups contain only data explicitly passed by the caller. No automatic full-device backup is performed.

## Validation
- `node scripts/test-v519.mjs`
- Prior v5.18, v5.17, v5.16, v5.15 and v5.13 suites
- JavaScript syntax checks for source modules and tests
- ZIP archive integrity check

## Build status
`public/app.js` must be regenerated using `npm ci` and `npm run build` when dependencies are available. Browser E2E and deployment checks remain required.
