# CORTEX v5.41 — Security Action Approval

- Added account-scoped, expiring approval records for sensitive session revocation.
- Added `POST /v1/security/approvals` to request revocation of a specific active session owned by the authenticated account.
- Requests targeting the current session are rejected; duplicate pending requests reuse the existing request.
- Disabled direct session-revocation API calls; session revocation must pass through the approval workflow.
- Added `GET /v1/security/approvals` and `POST /v1/security/approvals/:id/decision` for review, approval, or rejection.
- Approval is single-use, expires after 10 minutes, and performs the session revocation only after an explicit approve action.
- Added audit events for requested, rejected, failed, and executed approvals.
- Added Cloud Sync client methods and UI controls to request, approve, and reject session revocations.
- No automatic action is triggered by detection or simulation. Only session revocation is supported by this approval workflow.

## Deployment

Apply `api-d1/migrations/0013_security_action_approvals.sql`, deploy the Worker, then deploy the matching client.
