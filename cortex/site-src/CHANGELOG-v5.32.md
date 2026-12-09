# CORTEX v5.32 — Security Center

- Add an account-scoped security overview endpoint with active session/device totals and failed sign-in attempts over the previous seven days.
- Add a bounded security-event timeline for sign-ins, new devices, session creation/revocation, device revocation, and account registration.
- Record failed password sign-ins for known accounts without storing passwords or raw authentication tokens.
- Add Cloud Identity & Sync Security Center UI with refreshable metrics and recent activity.
- Add a D1 index for account/action/time security-event queries.

## Deployment
Apply `api-d1/migrations/0004_security_center.sql` after migrations 0001–0003, then deploy the Worker and client together.

## Scope and limitations
Failed sign-ins for unknown email addresses are intentionally not attributable to an account and are not written to an account's event timeline. This release does not provide email/SMS push notifications, IP geolocation, or automatic account lockout. Deploy to a real Cloudflare D1/Workers environment and run an end-to-end sign-in/revocation test before production use.
