# v5.43 deployment and validation checklist

1. Back up the D1 database.
2. Apply migrations in order through `0015_audit_chain_integrity.sql`.
3. Deploy the matching Worker and frontend together.
4. Generate several audit events and run **Verify audit chain**.
5. Export the audit JSON and confirm records are scoped to the signed-in account.
6. In staging, alter one `metadata_json` value and verify the endpoint reports an integrity failure; restore the test database afterward.
7. In staging, delete a chained row and verify sequence/head mismatch detection.
8. Run concurrent audit-producing requests and confirm no duplicate chain sequence or missing head updates.
9. Verify another account cannot inspect or export this account's audit records.

Do not enable production rollout until build and staging checks pass. The hash chain is tamper-evident, not a substitute for an externally anchored immutable audit archive.
