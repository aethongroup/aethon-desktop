# CORTEX v5.31 — Device Security & Session Control

- Bind each authenticated session to a client-generated device UUID.
- Automatically register a device at successful sign-in; reject revoked device IDs and enforce the existing 25-active-device cap.
- Add account-scoped active session listing and per-session revocation.
- Revoking a device invalidates all sessions bound to it.
- Realtime tickets and WebSocket attachments carry device identity; device revocation closes matching live sockets with close code 4001.
- Surface active sessions and revocation controls in Cloud Identity & Sync.
- Record new-device sign-in and session/device security audit events.

## Deployment
Apply `api-d1/migrations/0003_device_sessions.sql` after migrations 0001 and 0002, then deploy the Worker and Durable Object together. Existing sessions receive opaque IDs but remain unbound to a device until users sign in again.
