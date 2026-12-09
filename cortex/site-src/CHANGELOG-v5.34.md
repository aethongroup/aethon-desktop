# CORTEX v5.34 — Two-Factor Authentication (TOTP)

- Adds RFC 6238-compatible six-digit TOTP generation and ±1 time-step verification.
- Adds authenticated enrollment, confirmation, status, and disable endpoints.
- Encrypts authenticator secrets at rest with AES-256-GCM using the Worker secret `MFA_ENCRYPTION_KEY`.
- Requires a valid TOTP code at sign-in for accounts with MFA enabled.
- Adds Cloud Sync UI for authenticator enrollment and login OTP entry.
- Adds rate limits to enrollment confirmation and disable operations; login remains rate-limited.

## Deployment requirements

1. Apply `api-d1/migrations/0006_totp_mfa.sql` to D1.
2. Configure Worker secret `MFA_ENCRYPTION_KEY` with at least 32 characters of high-entropy random material. Keep it backed up securely; losing it makes enrolled TOTP secrets undecryptable.
3. Deploy the Worker and frontend together.
4. Validate enrollment, sign-in challenge, and disable flow against a staging D1 database before production.

## Current limitations

- Recovery codes are not included in v5.34. Keep an alternative authenticated session available before enabling MFA.
- No QR renderer is included; the UI exposes the standard `otpauth://` URI and manual secret for authenticator apps.
- Live Cloudflare deployment and browser end-to-end tests were not run in this environment.
