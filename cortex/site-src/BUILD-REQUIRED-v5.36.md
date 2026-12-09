# Build and deployment requirements — v5.36

1. Apply `api-d1/migrations/0008_login_attempt_protection.sql` to the production D1 database.
2. Deploy the updated `api-d1/cortex-worker.js` Worker.
3. Deploy the matching frontend package.
4. Verify repeated invalid logins from one IP/email pair: 8 failures are accepted as failed credentials; the next attempt is throttled until the 15-minute rolling window allows another attempt.
5. Verify a successful login clears only that email/IP pair's failed-attempt history.
6. Verify a different IP is not blocked by another IP's attempts.
7. Consider scheduled cleanup of rows older than 30 days once production traffic is observed.

A local syntax/test pass does not replace a live Cloudflare D1/Worker deployment test.
