# Build & deployment requirements — v5.38

- Run `npm ci` and `npm run build` in the project root.
- Apply `api-d1/migrations/0010_security_alert_workflow.sql` to an existing v5.37 D1 database.
- Deploy `api-d1/cortex-worker.js` and the updated client together.
- Confirm `ALLOWED_ORIGIN` is an exact HTTPS origin; do not use `*`.
- Verify alert listing and lifecycle transitions using two separate test accounts.

Automated source tests cover versions v5.13–v5.38. The production bundle and live Cloudflare deployment remain unverified here.
