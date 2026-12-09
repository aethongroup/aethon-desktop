# v5.42 deployment checklist

1. Back up the D1 database.
2. Apply migrations in order through `0014_security_execution_reliability.sql`.
3. Deploy the matching Cloudflare Worker and frontend together.
4. In a staging account, request a session-revocation approval and approve it.
5. Repeat the same approval decision and verify it returns an idempotent success without executing a second mutation.
6. Simulate a Worker interruption after the session mutation but before the execution receipt; after the 60-second lease, retry and verify the receipt is recovered.
7. Verify another account cannot list, decide, or recover the approval.
8. Verify rejected, expired, failed, and current-session-target approvals cannot be executed.

Do not enable production rollout until the staging checks and build pass.
