# CORTEX v5.29 — Real-Time Cloud Infrastructure

## Added
- Per-user Cloudflare Durable Object rooms for WebSocket connections.
- Authenticated one-time realtime tickets (`POST /v1/realtime/ticket`) with a 60-second expiry and single-use consumption in D1.
- WebSocket gateway (`GET /v1/realtime?ticket=...`) that validates and consumes the ticket before routing to the user's room.
- Server-push `sync.updated` events after accepted cloud changes.
- Presence count events and ready messages for connected devices.
- Client realtime module with event subscriptions, connection status, explicit disconnect, and bounded reconnect delay.
- WebSocket client credentials remain memory-only; the WebSocket URL carries only a short-lived one-time ticket, never the bearer token.

## Deployment
1. Apply the updated `api-d1/cortex-schema.sql` to the existing D1 database to create `cortex_realtime_tickets`.
2. Deploy with the updated `api-d1/cortex-wrangler.toml`; the `v1` Durable Object migration creates `CortexRealtimeRoom`.
3. Ensure the frontend is served over HTTPS and the Worker `ALLOWED_ORIGIN` exactly matches its origin.
4. Use the v5.29 client module with the existing in-memory access token: call `connectCloudRealtime(token)` and subscribe using `onCloudRealtime(callback)`.
5. Deploy the Worker before enabling realtime in production. Existing HTTP sync remains available when realtime is disconnected.

## Event contract
- `ready`: socket established, includes current room connection count.
- `presence`: current connection count for the authenticated user's room.
- `sync.updated`: one or more change IDs were accepted by the sync API.
- `connected`, `disconnected`, `error`: client-side lifecycle events.

## Security boundaries
- Tickets are random, hashed at rest, expire after 60 seconds, and are consumed once.
- Durable Object rooms are partitioned by authenticated user ID; clients cannot select another user's room.
- Client messages are not broadcast; only `ping` is answered. Server-push events are sent by the authenticated Worker.
- Presence is an active connection count, not a durable device registry. A browser tab is counted as one connection.
- This is infrastructure code, not a deployed service. No live WebSocket endpoint is included.
- The one-time ticket appears in the WebSocket URL; keep it short-lived, redact query strings from access logs, and use HTTPS/WSS.

## Validation
- `node scripts/test-v529.mjs`
- `node --check api-d1/cortex-worker.js`
- `node --check api-d1/cortex-realtime.js`
- `node --check src/cloud-realtime.js`
- Existing regression scripts for v5.28 through v5.13.
- ZIP integrity check.

## Build status
The frontend production bundle remains unchanged. Run `npm ci` and `npm run build` when dependencies are available. Live WebSocket integration requires deployment to Cloudflare with D1 and Durable Objects enabled.
