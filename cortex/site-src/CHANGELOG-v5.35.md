# CORTEX v5.35 — MFA Recovery Codes

- Issues ten one-time recovery codes when TOTP enrollment is confirmed.
- Stores only SHA-256 digests scoped to the account; plaintext codes are returned once.
- Accepts a recovery code at sign-in and consumes it atomically using DELETE ... RETURNING.
- Allows regeneration after verifying a current TOTP code; all previous codes are invalidated.
- Deletes recovery codes when MFA is disabled.
- Adds security audit events for recovery-code use and rotation.
- Updates sign-in and MFA UI to accept recovery codes.

## Deployment
Apply `api-d1/migrations/0007_mfa_recovery_codes.sql`, then deploy the Worker and frontend together. Keep `MFA_ENCRYPTION_KEY` configured.

## Limitations
Cloudflare D1 deployment and end-to-end login/recovery were not exercised in this local validation environment. Production bundle build must be run in an environment with project dependencies installed.
