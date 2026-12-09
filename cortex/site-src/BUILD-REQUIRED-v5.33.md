# Build and deployment requirements — v5.33

1. Apply D1 migrations 0001 through 0005 in order.
2. Deploy `api-d1/cortex-worker.js` and `api-d1/cortex-realtime.js` together.
3. Configure `ALLOWED_ORIGIN` to the exact HTTPS client origin; never use `*`.
4. Build and deploy the client assets with the configured build command.
5. Verify password change with correct and incorrect current passwords, password policy rejection, preservation of the current session, and revocation of other sessions.
6. Confirm the password-change audit events in the Security Center.

Source tests do not substitute for a live Cloudflare deployment test.
