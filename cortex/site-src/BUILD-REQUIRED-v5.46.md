# Build and deployment requirements — v5.46

1. Apply `api-d1/migrations/0016_auditor_access_governance.sql` to the existing D1 database.
2. Keep `REPORT_SIGNING_PRIVATE_JWK` as a Worker secret and `REPORT_SIGNING_PUBLIC_JWK` configured.
3. Deploy `api-d1/cortex-worker.js` and the frontend from the same release.
4. Host the frontend on the exact `ALLOWED_ORIGIN`; the auditor page/client must use that origin.
5. Create a share only after audit-chain verification succeeds. Share tokens are one-time display secrets; distribute them separately over a trusted channel.
6. Revoke shares after review or immediately if a token is exposed.

The share grants read-only access to a signed snapshot, not general auditor account access. Production build and Cloudflare deployment must be run in the target environment.
