# Build / deployment requirements — v5.47

1. Apply `api-d1/migrations/0017_auditor_identity_rbac.sql` to the Cloudflare D1 database (or recreate from `api-d1/cortex-schema.sql`).
2. Deploy `api-d1/cortex-worker.js` with the existing Cloudflare Worker bindings and `ALLOWED_ORIGIN` configuration.
3. Deploy the frontend bundle after installing dependencies and running the repository build command.
4. Create an existing signed auditor share first, then issue an invitation for the auditor's email and that share ID. Deliver the returned invitation token out of band.
5. The invitee accepts using `/v1/auditor/invitations/accept`, signs in using `/v1/auditor/auth/session`, then reads only the granted report via `/v1/auditor/reports/{shareId}`.
6. Verify revocation, expired invitation, expired report share, invalid credentials, and cross-owner report denial in the deployed environment.

Auditor MFA is not included in this release. Do not represent v5.47 auditor sign-in as MFA-protected.
