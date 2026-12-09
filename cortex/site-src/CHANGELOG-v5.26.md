# CORTEX v5.26 — Developer Identity & Publisher Profiles

## Added
- Local publisher profiles with unique IDs, display names, optional email addresses, and local role labels.
- Create, edit, switch, and delete profile operations with input validation and bounded account activity history.
- Active publisher association on newly created Developer Studio projects.
- Marketplace submission ownership metadata and protection against submitting a project while a different local publisher profile is active.
- New Developer Accounts application and `window.__omni.core` identity APIs and diagnostics.
- Existing projects without publisher metadata remain compatible and can be associated with the active publisher when submitted.

## Security and scope boundaries
- Profiles and roles are local browser data, not authenticated accounts. There are no passwords, sessions, remote identity provider, email verification, or server-side authorization.
- Role labels are organizational metadata and must not be treated as a security boundary. A user with browser storage access can modify local data.
- Marketplace ownership is a local workflow safeguard, not cryptographic proof of authorship.

## Validation
- `node scripts/test-v526.mjs`
- Regression tests v5.25 through v5.13
- `node --check` for all source and test JavaScript files
- ZIP integrity check

## Build status
Production bundle regeneration and browser E2E remain pending. Run `npm ci` and `npm run build` when dependencies are available.
