# Build and deployment required — v5.29

This archive contains source changes. The prebuilt frontend bundle was not regenerated in this environment.

## Frontend build
```sh
npm ci
npm run build
```

## Cloud deployment
1. Apply `api-d1/cortex-schema.sql` to the configured D1 database.
2. Replace the D1 database ID in `api-d1/cortex-wrangler.toml`.
3. Set `ALLOWED_ORIGIN` to the exact production frontend origin.
4. Deploy using `npx wrangler deploy --config api-d1/cortex-wrangler.toml`.
5. Verify `/health`, authentication, ticket issuance, and a real WSS connection before enabling production use.
