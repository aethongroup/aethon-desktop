# Build and deployment required — v5.37

1. Apply `api-d1/migrations/0009_security_alerts.sql` to the target D1 database.
2. Deploy the updated Worker and client assets together.
3. Verify authenticated alert listing, account isolation, acknowledgement idempotency, and new-device / repeated-failure alert generation in a staging Cloudflare environment.
4. Run `npm install` and `npm run build` in an environment with dependencies available.

The source validation suite does not substitute for a live Cloudflare integration test.
