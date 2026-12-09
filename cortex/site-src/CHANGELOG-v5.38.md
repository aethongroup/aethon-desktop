# CORTEX v5.38 — Security Operations & Alert Lifecycle

- Added severity and lifecycle filters for account-scoped security alerts.
- Added explicit alert transitions: open → acknowledged → resolved, plus reopen.
- Added `resolved_at` persistence and an index for filtered account-scoped queries.
- Added authenticated `POST /v1/security/alerts/:id/action` with strict action allowlisting.
- Added audit records for acknowledge, resolve, and reopen actions.
- Updated Cloud Security Center with severity/status filters and lifecycle controls.
- Preserved the legacy acknowledge endpoint for backward compatibility.

## Deployment

1. Apply `api-d1/migrations/0010_security_alert_workflow.sql` to existing v5.37 D1 databases.
2. Deploy the updated Worker and client together.
3. Verify that one account cannot read or change another account's alerts.

## Limitations

- Alert classification remains deterministic and rule-based; it is not ML-based threat detection.
- Cloudflare production deployment and live D1 isolation tests have not been run in this build environment.
- Production bundle generation requires installing the declared npm dependencies.
