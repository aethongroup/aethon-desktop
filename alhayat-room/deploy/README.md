# Al-Hayat room — deploy package

What is in here:

- `src/index.js` — the Worker. Sends `/room/<id>/events` and `/room/<id>/send` to that room's Durable Object; everything else is the app.
- `src/room.js` — the Durable Object: one per room, holds who is present and the last 60 messages (SQLite storage).
- `public/` — the app itself (static assets, no build step).
- `room-server.js` — the same room logic as a plain Node server, for running it locally with `node room-server.js` (port 8100).
- `wrangler.jsonc` — the deploy config: static assets, the ROOM binding, and the `new_sqlite_classes` migration (required on the free plan).

## Deploy

    npm install
    npx wrangler deploy

Wrangler prints the URL it deployed to, e.g. `https://alhayat-room.<account>.workers.dev`.

## Hand back

1. That URL.
2. Confirmation it deployed on the Workers Free plan (Durable Objects on free are SQLite-backed only, which this config uses).

## After the URL is in hand

The app has one constant to change: `ROOM` in `app.js`, currently `http://127.0.0.1:8100`. It becomes `<url>/room/main` and the room is live for every phone that opens the app.

## Free plan notes (Cloudflare docs, 15 Dec 2026)

- Free per day: 100,000 requests, 13,000 GB-s duration, 5M rows read, 100,000 rows written, 5 GB stored.
- Duration is charged while an object is active. This build keeps an SSE stream open per client, which keeps the object active; that is fine for a class-sized room and well inside the daily allowance, but the next version should move the client to a WebSocket and use the Hibernation API so an idle room costs nothing.
- Opening a connection is one request; there is no charge for outgoing WebSocket messages.
