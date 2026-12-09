# Build and deployment requirements — v5.32

1. Apply D1 migrations 0001, 0002, 0003, then 0004 in order.
2. Deploy `api-d1/cortex-worker.js` and `api-d1/cortex-realtime.js` together.
3. Configure `ALLOWED_ORIGIN` to the exact HTTPS client origin; never use `*`.
4. Build the client with the project's configured build command and deploy the generated assets.
5. Verify sign-in, active-session listing, device/session revocation, Security Center overview, and the event timeline against the deployed service.

The source test suite does not substitute for a live Cloudflare deployment test.
