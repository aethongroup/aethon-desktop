# Build and deployment requirements — v5.41

1. Apply `api-d1/migrations/0013_security_action_approvals.sql` to the existing Cloudflare D1 database.
2. Deploy `api-d1/cortex-worker.js` with the existing D1 and Durable Object bindings.
3. Deploy the matching client application.
4. Verify account isolation, pending-request expiry, duplicate-request behavior, rejection, approval, repeated approval attempts, current-session protection, and session revocation in a staging Cloudflare environment.

The local source validation does not replace a Cloudflare staging deployment or a production bundle build.
