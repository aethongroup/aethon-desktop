# CORTEX v5.39 — Security Policy Engine

- Added per-account security policy storage and authenticated GET/PUT `/v1/security/policy` endpoints.
- Added validated monitor/enforce policy mode, new-device alert toggle, repeated-failure alert toggle, and threshold (2–20).
- Login alert generation now honors the account's configured alert toggles and threshold.
- Added Security Policy controls to Cloud Identity & Sync.
- Added migration `0011_security_policy_engine.sql` and updated fresh-install `cortex-schema.sql`.
- `enforce` is currently a reserved policy mode; v5.39 performs monitoring and alerting only and does not automatically revoke sessions or block accounts.
