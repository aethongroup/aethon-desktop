# Build and deployment required — v5.28

Frontend bundle: run `npm ci && npm run build` to regenerate `public/app.js` and `public/sw.js`.

Cloud backend: create a Cloudflare D1 database, set its ID and exact `ALLOWED_ORIGIN` in `api-d1/cortex-wrangler.toml`, apply `api-d1/cortex-schema.sql`, then deploy `api-d1/cortex-worker.js` with Wrangler. This source archive does not deploy cloud infrastructure or contain production secrets.

After deployment, configure the Cloud Sync app with the Worker HTTPS origin. Registration endpoint: `POST /v1/auth/register`; sign-in and sync match the v5.27 client contract. Run live tests against the deployed D1 instance before production use.
