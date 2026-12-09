# Build and deployment requirements — v5.35

1. Install dependencies with `npm ci`.
2. Run `node scripts/test-v535.mjs` and the full regression suite.
3. Apply `api-d1/migrations/0007_mfa_recovery_codes.sql` to D1.
4. Ensure Worker secret `MFA_ENCRYPTION_KEY` is configured.
5. Deploy Worker and frontend together.
6. Verify TOTP login, one-time recovery-code login, rejection on second use, regeneration invalidating prior codes, and MFA disable cleanup in a staging account.
