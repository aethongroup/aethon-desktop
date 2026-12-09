# CORTEX v5.44 — External Audit Anchoring

- Added optional Cloudflare R2-backed external audit checkpoints, stored separately from D1.
- Added account-scoped create/list endpoints for audit anchors.
- Require a complete valid chained-audit verification before creating a checkpoint.
- Verify the written R2 object by reading it back; detect conflicting existing checkpoints and return idempotently for an identical sequence/hash.
- Added Cloud Sync client methods and Audit Integrity controls to create and inspect external anchors.
- Added optional `AUDIT_ANCHORS` R2 binding instructions to the Wrangler configuration.

## Deployment

Create an R2 bucket named `cortex-audit-anchors`, uncomment the `[[r2_buckets]]` binding in `api-d1/cortex-wrangler.toml`, then deploy the Worker and frontend. No D1 migration is required.

R2 storage is independent of D1, but immutability/retention is not enabled by this code. Configure bucket-level retention/object-lock controls where available and restrict bucket write permissions. A compromised R2 administrator could still replace anchors.
