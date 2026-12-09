# Build and deployment requirements — v5.34

- Apply `api-d1/migrations/0006_totp_mfa.sql`.
- Set Worker secret `MFA_ENCRYPTION_KEY` (minimum 32 characters; use a cryptographically random value).
- Deploy Worker and frontend together.
- Test enrollment, invalid/valid TOTP, MFA-required login, successful OTP login, and MFA disable in staging.
- Recovery codes are not implemented in this release; do not enable MFA on a production account until an alternate recovery path is established.
