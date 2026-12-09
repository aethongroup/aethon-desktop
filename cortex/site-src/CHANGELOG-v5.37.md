# CORTEX v5.37 — Security Intelligence & Alerts

- Added persistent, account-scoped security alerts in D1.
- Creates a medium-severity alert when a previously unseen device signs in.
- Creates a high-severity alert when a successful sign-in follows at least four failed password attempts from the same email/IP pair in the preceding 15-minute window.
- Added authenticated endpoints to list alerts and acknowledge an alert; all reads and updates are scoped to the authenticated account.
- Added Security Center UI for reviewing and acknowledging alerts.

## Limitations

- This is deterministic rule-based detection, not machine learning or geolocation analysis.
- Alert creation occurs after password verification and before session issuance; production behavior still requires D1/Worker deployment testing.
