# Build and deployment requirements — v5.39

1. For an existing D1 database, apply migrations through `0011_security_policy_engine.sql` in order.
2. For a fresh D1 database, apply `cortex-schema.sql` (which now includes the v5.39 policy table).
3. Deploy the updated Worker and client together.
4. Verify authenticated GET/PUT `/v1/security/policy`, cross-account isolation, invalid policy rejection, and login alert behavior against a staging D1 database.
5. `enforce` is a reserved mode only; no automated enforcement actions are implemented in this release.
6. Production build and live Cloudflare deployment were not run in the local validation environment.
