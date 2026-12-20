# Deploying MAKTAB

Two moving parts: the Worker (app + API in one file) and a D1 database.

```bash
npm i -g wrangler          # or npx wrangler
wrangler login             # opens Cloudflare in a browser

wrangler d1 create maktab  # prints database_id -> paste into wrangler.toml
node worker/build.mjs      # bundles web/ into worker/static.mjs
wrangler d1 execute maktab --remote --file=worker/schema.sql
wrangler d1 execute maktab --remote --file=worker/seed.sql
wrangler deploy            # prints https://maktab.<account>.workers.dev
```

`worker/schema.sql` is generated from `server/db.mjs` (SCHEMA) and `worker/seed.sql`
from the same seed the local build uses, so the deployed workspace starts with the
same demo data as the pictures.

Without an interactive login, use a token:

```bash
export CLOUDFLARE_API_TOKEN=...   # Workers Scripts:Edit, D1:Edit
export CLOUDFLARE_ACCOUNT_ID=...
wrangler deploy
```

## What is where

- `worker/worker.mjs` - routes, D1 queries, Workers AI call, SSE stream, cron demo traffic.
- `server/engine.mjs` - the pure decision helpers (business hours, FAQ match, reply composition)
  shared by the local server and the Worker, so an away reply or an FAQ answer behaves the same in both.
- `server/server.mjs` - the local build (node:sqlite, same API, used for the screenshots and tests).
- `worker/static.mjs` - generated: the web client inside the Worker, so one deploy serves app + API.
