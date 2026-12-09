# CORTEX v5.28 — Backend & API Architecture

## Added
- Deployable Cloudflare Worker backend dedicated to CORTEX, separate from the existing Omniverse API worker.
- D1 schema for users, sessions, per-user sync changes, and audit events.
- Account registration at `POST /v1/auth/register`.
- Password sign-in at `POST /v1/auth/session`, compatible with the v5.27 client contract.
- PBKDF2-SHA-256 password hashing with per-account random salts and 210,000 iterations.
- Opaque random bearer sessions; only SHA-256 token digests are stored; seven-day expiry and logout revocation.
- Authenticated `GET /v1/auth/me`, `POST /v1/auth/logout`, and per-user `GET/POST /v1/sync/changes`.
- Input validation, bounded request and payload sizes, basic per-isolate rate limits, audit records, explicit origin allow-list, and no-store response headers.
- Deployment template `api-d1/cortex-wrangler.toml` and D1 schema `api-d1/cortex-schema.sql`.

## Deployment
1. Create a Cloudflare D1 database and replace the placeholder `database_id` in `api-d1/cortex-wrangler.toml`.
2. Set `ALLOWED_ORIGIN` to the exact production CORTEX frontend origin.
3. Apply `npx wrangler d1 execute cortex-cloud-db --remote --file=api-d1/cortex-schema.sql`.
4. Deploy with `npx wrangler deploy --config api-d1/cortex-wrangler.toml`.
5. Configure the CORTEX Cloud Sync API URL to the deployed Worker origin. Register with `/v1/auth/register`, then sign in using the existing `/v1/auth/session` client.

## Security boundaries
- This is a deployable backend implementation, but it is not deployed by this archive. No live cloud URL or production database is included.
- Configure the exact frontend origin; wildcard CORS is rejected. Use HTTPS only in production.
- Rate limiting in this reference uses Worker-isolate memory and is best-effort; configure Cloudflare rate limiting/WAF for global enforcement.
- Sync data is user-scoped. This API stores opaque application change records; it does not yet implement application-specific schemas, marketplace publishing, email verification, password reset, MFA, or administrative account recovery.
- The client currently has sign-in and sync methods; account registration can be called through the API until a registration UI is added.

## Validation
- `node scripts/test-v528.mjs`
- `node --check api-d1/cortex-worker.js`
- `node --check scripts/test-v528.mjs`
- Existing regression scripts v5.27 through v5.13.
- ZIP integrity check.

## Build status
The frontend production bundle remains unchanged; run `npm ci` and `npm run build` when dependencies are available. Backend deployment and live integration tests require a Cloudflare account and D1 database.
