# CORTEX v5.45 — Signed Audit Reports

- Added account-scoped, auditor-ready audit report generation.
- Reports are issued only after a complete valid chained-audit verification.
- Added ECDSA P-256 / SHA-256 digital signatures using a Worker-held private JWK.
- Included the public JWK, key fingerprint (`keyId`), report payload and signature in the exported JSON.
- Added Cloud Sync client support and a Security Center control to download signed reports.
- No D1 migration is required.

## Trust model

The included public key permits mathematical signature verification, but does not by itself establish who owns the key. Auditors must pin `keyId` through a trusted out-of-band channel. Keep the private JWK only in a Cloudflare Worker secret and rotate keys deliberately. Reports contain at most the latest 500 audit events. Legacy unchained events remain counted in the report and are not represented as cryptographically verified.
- Added a standalone Node.js verifier (`scripts/verify-audit-report.mjs`) with optional trusted-key pinning via `CORTEX_TRUSTED_AUDIT_KEY_ID`.
