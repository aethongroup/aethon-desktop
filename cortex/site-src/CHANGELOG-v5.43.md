# CORTEX v5.43 — Security Audit Integrity

## Added
- Per-account SHA-256 hash chaining for newly written audit events.
- D1 uniqueness on `(user_id, chain_seq)` with bounded retry for concurrent append collisions.
- Integrity verification endpoint: `GET /v1/security/audit/integrity`.
- Account-scoped JSON export endpoint: `GET /v1/security/audit/export?limit=200`.
- Security Center controls to verify the chain and export audit records.
- Explicit reporting of legacy, pre-chain audit records; historical rows are not falsely marked verified.

## Migration
Apply `api-d1/migrations/0015_audit_chain_integrity.sql` after migrations through `0014`.

## Security limitations
- The chain is tamper-evident for changes that do not also rewrite the chain head. It is not immutable against an administrator with write access to the D1 database who can rewrite the entire chain.
- Historical audit records remain unchained and are reported separately.
- Verification checks at most 10,000 chained records per request; larger histories are reported as truncated/incomplete.
- Production build, Cloudflare D1 concurrency testing, and live deployment remain required before production approval.
