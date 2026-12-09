# CORTEX v5.36 — Persistent Login Protection

- Added D1-backed failed-login tracking keyed by SHA-256 digests of normalized email and client IP.
- Blocks the same email/IP pair after 8 failed password checks in a rolling 15-minute window.
- Returns `login_temporarily_blocked` with a calculated `retryAfterSeconds` value.
- Clears the pair's failed-attempt history after successful password verification.
- Increased the per-isolate login request ceiling to 12/minute so the persistent policy is the controlling threshold for repeated failures.
- Added migration `0008_login_attempt_protection.sql` and exported policy constants for tests.

## Notes

- This is a per-email/per-IP throttle, not an account-wide lockout; it reduces the risk of one attacker locking out a victim from another network.
- The in-memory per-isolate limiter remains a supplemental control, not a globally consistent rate limiter.
- D1 deployment and production Worker validation are still required.
