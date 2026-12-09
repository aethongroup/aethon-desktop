# Build and deployment requirements — v5.44

1. Install dependencies with `npm ci`.
2. Run `npm run build` to generate `public/app.js` and update the service worker build stamp.
3. Create the Cloudflare R2 bucket `cortex-audit-anchors`.
4. Uncomment the `AUDIT_ANCHORS` R2 binding in `api-d1/cortex-wrangler.toml`.
5. Deploy the Worker and frontend together.
6. Authenticate, run **Verify audit chain**, then **Create external anchor**.
7. Run **View anchors** and verify that the new sequence/hash appears.

No D1 migration is required for v5.44. The anchor endpoints return `503 audit_anchor_storage_not_configured` until the R2 binding exists.

The local source-level tests do not replace a deployed Cloudflare D1 + R2 integration test. R2 retention/immutability must be configured separately; the Worker does not claim cryptographic immutability against a bucket administrator.
