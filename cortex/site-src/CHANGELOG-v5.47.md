# CORTEX v5.47 — Auditor Identity & Scoped RBAC

## Added
- Independent auditor accounts with unique email identities and PBKDF2-SHA256 password hashes (210,000 iterations, random per-user salts).
- Owner-issued, single-use invitations: token hashes only are stored; invitations expire after seven days and are bound to an existing, active report share.
- Independent auditor login and eight-hour revocable bearer sessions; auditor sessions are stored separately from owner sessions.
- Membership roles (`auditor`, `reviewer`) and explicit per-report read grants. The current two roles are descriptive governance roles; both are deliberately limited to read-only report access in this release.
- Auditor report endpoint checks active membership, grant, report-share expiry and revocation before returning the signed snapshot.
- Membership revocation also revokes all report grants; auditor activity records invitation acceptance, login, report view and logout.
- Owner API and client helpers for invitations, membership listing, invitation revocation, membership revocation and per-member activity review; auditor client helpers for acceptance, login and report retrieval.

## Security boundaries / limitations
- Auditor identities are separate from owner accounts and cannot call owner APIs with auditor sessions.
- Invitations and sessions use SHA-256 token digests with domain separation; plaintext tokens are returned only at issuance.
- No MFA is enabled for auditor identities in v5.47. Add auditor TOTP enrollment and recovery in v5.48 before treating auditor login as MFA-protected.
- `auditor` and `reviewer` are distinct role labels, but do not yet have different permission matrices; both have report-view-only authority.
- The invitation email delivery is out of band: the owner must deliver the one-time token through a trusted channel.
- No live Cloudflare deployment or production browser build is performed by this source package.
