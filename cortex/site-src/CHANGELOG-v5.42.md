# CORTEX v5.42 — Security Reliability & Recovery

## Added
- Durable execution state and receipts for approved security actions.
- Lease-based recovery for an approved action left in `running` after a Worker interruption.
- Idempotent replay response for actions already marked successful.
- Recovery-safe session revocation: if a prior attempt revoked the target session but failed before writing its receipt, a retry recognizes the completed mutation and records success instead of failing.
- Approval list now exposes execution state, attempt count, result receipt, and completion timestamp.
- UI offers a retry action for interrupted executions.
- Audit events for execution start and recovery.

## Migration
Apply `api-d1/migrations/0014_security_execution_reliability.sql` after migrations through `0013`.

## Operational notes
- Recovery lease: 60 seconds. Retrying sooner returns `execution_in_progress`.
- Existing v5.41 approvals already marked `approved` are migrated as completed because v5.41 executed them synchronously before returning success.
- This remains an account-scoped D1 workflow; live Cloudflare concurrency and failure-injection tests are still required before production approval.
- Production build and live deployment are not claimed unless run in the target environment.
