# Build and deployment requirements — v5.31

1. Apply migrations in order: `0001` (if present), `0002_devices.sql`, then `0003_device_sessions.sql` to the production D1 database.
2. Deploy the Worker and Durable Object together so realtime sockets use device attachments and revocation handling.
3. Build the frontend with `npm install && npm run build` in the project environment.
4. Verify sign-in, new-device registration, session listing, individual session revocation, device revocation, and WebSocket closure on a deployed test account.

The source-level test suite does not substitute for a live Cloudflare/D1 deployment test. Existing WebSocket clients connected before this version have no device identity attached and cannot be selectively closed by this migration; they will close naturally or when their connection is otherwise terminated.
