# CORTEX v5.27 — Cloud Identity & Sync Foundation

## Added
- Cloud Sync application with configurable API endpoint, account sign-in, session clearing, pending-change outbox, and manual synchronization.
- HTTPS-only API origin configuration, with localhost HTTP permitted for development.
- Bearer access tokens are memory-only and are never written to localStorage; requests omit cookies, reject redirects, and avoid referrer leakage.
- Bounded persistent outbox (200 changes), payload validation and size limits, accepted-ID acknowledgements, and preservation of unaccepted changes after partial sync or conflicts.
- Cloud Sync diagnostics exposed through `window.__omni.core.cloudSync` and related methods.
- Server contract expected by this client: `POST /v1/auth/session` returning `{accessToken,user?,expiresAt?}` and `POST /v1/sync/changes` returning `{acceptedIds,conflicts?}`.

## Scope and security boundaries
- This release is a client-side integration foundation. No cloud backend, account database, registration flow, email verification, password reset, token refresh, or production identity provider is included.
- A compatible server must implement authentication, authorization, rate limiting, input validation, audit logging, revocation, and conflict semantics. Never deploy with a test server or disable TLS.
- Passwords are sent only to the configured API over HTTPS and are not persisted by this client. Access tokens are held in memory and are lost on reload. The outbox stores only caller-supplied change payloads locally; do not queue secrets.
- The sample diagnostic change is optional and is not a real project synchronization adapter. The server must authorize every change against the authenticated user.

## Validation
- `node scripts/test-v527.mjs`
- Regression tests v5.26 through v5.13
- `node --check` for all source and test JavaScript files
- ZIP integrity check

## Build status
Production bundle regeneration and browser E2E remain pending. Run `npm ci` and `npm run build` when dependencies are available.
