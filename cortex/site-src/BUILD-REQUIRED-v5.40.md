# Build and deployment requirements — v5.40

1. Apply D1 migration `0012_security_response_simulation.sql` after migrations through `0011`.
2. Deploy the updated Cloudflare Worker.
3. Deploy the matching client bundle.
4. Verify authenticated users can simulate only alerts belonging to their own account.
5. Verify response records are isolated by `user_id` and no account state is changed by simulation.

Production build and live Cloudflare validation must be run in the deployment environment. The source-level test does not replace those checks.
