# CORTEX v5.40 — Security Response Simulation

- Added account-scoped response simulation records linked to security alerts.
- Added POST `/v1/security/alerts/:id/simulate` and GET `/v1/security/responses`.
- Recommended response mapping is explicit and non-executing: new-device alerts -> review_new_device; repeated-failure alerts -> temporary_login_cooldown; all other alerts -> manual_session_review.
- Every simulation records `execution: simulation_only` and `mutatedAccountState: false` and writes an audit event.
- Added Cloud Sync client methods and Security Center controls to run and review simulations.
- No session revocation, login blocking, device revocation, or other automatic account mutation is performed by this release.

## Deployment

Apply `api-d1/migrations/0012_security_response_simulation.sql`, deploy the Worker, then deploy the matching client.
