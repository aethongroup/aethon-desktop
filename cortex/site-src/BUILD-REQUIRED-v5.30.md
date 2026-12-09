# Build and deployment required — v5.30

The source and tests are updated, but `public/app.js` is not regenerated. Run `npm ci` then `npm run build`. Apply `api-d1/migrations/0002_devices.sql` to Cloudflare D1 and deploy the Worker before using cloud device management. Revoking a device currently revokes its device-registry record only; live socket termination and per-device session revocation are not implemented in this release.
