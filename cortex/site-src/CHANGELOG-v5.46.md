# CORTEX v5.46 — Auditor Access & Governance

## Added
- Account-scoped, time-limited read-only auditor shares of a fully verified signed audit report.
- One-time display of a 256-bit random share token; only a domain-separated SHA-256 token hash is stored.
- Share expiry from 1 hour to 7 days, maximum 10 active shares per account, and immediate revocation.
- Auditor access endpoint accepts the token in a POST body (never in a URL) and returns only the signed report envelope.
- Access log records timestamp, auditor label, keyed-by-share IP digest, and bounded user-agent string.
- Account owner can list shares, inspect access logs, and revoke shares.

## Security boundaries
- Auditor access is read-only and does not create an account session.
- The share grants access to a snapshot of the signed report (up to the existing 500-event report scope), not live account APIs.
- A valid signature proves report integrity relative to the signing key; owners/auditors must independently pin the key ID.
- Token is returned only at creation and is not recoverable from the database.

## Deployment
Apply `api-d1/migrations/0016_auditor_access_governance.sql`, then deploy Worker and frontend together. Existing report signing secrets remain required.
