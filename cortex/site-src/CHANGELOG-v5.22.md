# CORTEX v5.22 — Update & Package Manager

## Added
- Package Manager app for inspecting the bundled catalog and locally installed package records.
- Strict package manifest validation (identifier, display name, semantic triplet version and release channel).
- Version comparison, update discovery against an explicitly supplied catalog, update records and bounded rollback history.
- Install, update, uninstall and rollback operations with a bounded audit history.
- Export, validate and import of package-state backups.
- Public API exposed under `window.__omni.core` for package inventory and management.

## Security and scope
- The catalog is bundled and metadata-only. This release does not download, evaluate or execute third-party code.
- Update checks compare installed records with the bundled catalog; no remote update server or signature verification is implemented.
- Install/uninstall manage package metadata only and do not alter arbitrary app source files.

## Validation
- `node scripts/test-v522.mjs`
- Regression tests v5.21 through v5.13.
- JavaScript syntax checks and ZIP integrity.

## Build status
Production bundle regeneration and browser E2E remain pending. Run `npm ci` and `npm run build` when dependencies are available.
