# CORTEX v5.33 — Account Protection

- Add authenticated password-change endpoint requiring the current password.
- Enforce a 12–256 character new-password length and reject reuse of the current password.
- Derive the replacement credential using the existing PBKDF2-SHA256 policy (210,000 iterations) and a fresh random salt.
- Revoke all other active account sessions while preserving the session that performed the password change.
- Audit successful and failed password-change attempts without recording credentials.
- Add password-change controls to Cloud Identity & Sync.
- Add a partial D1 index for password-change audit events.

## Deployment
Apply migrations 0001–0005 in order, then deploy the Worker and client together.

## Scope and limitations
This release does not implement password-reset email, MFA, passkeys, or distributed rate limiting. The in-memory rate limiter remains isolate-local. Test against a real Cloudflare D1 deployment before production use.
