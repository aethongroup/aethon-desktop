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

## The dvh trap, measured 2026-12-27

`worker/static.mjs` is generated from `web/styles.css`, and for a while the two disagreed: the source wrote
`height:100vh;height:100dvh` on all 26 of its heights, and the committed artifact carried 26 `dvh`
declarations with **no `100vh` at all**. On any runtime older than Chromium 108 every one of those boxes
had no height and fell to auto. `node worker/build.mjs` fixed it - 26 declarations, all 26 paired.

The live page at maktab-library.pages.dev is older still: its single 577KB style block contains no real
`dvh` declaration (the three "dvh" strings in the file are base64 font bytes) and one `min-height:100vh` on
body. So the served artifact predates this fix, and a deploy is owed before anything about the served page
can be claimed.

Who can deploy it, measured the same night with the standing Pages token in the vault: that token reaches
account `958e5017...` only (`datumhq`, `almahdy-store-gate`, `datum-dl`, `datum-hub`, `orion`) and gets
`403 / code 10000 Authentication error` on `a219dfe21bd9594e1d9903b361b4e1bf`, the account that owns
`maktab-library`. A token scoped to one account cannot publish to the other; maktab's deploy needs a token
minted on `a219dfe2`, which is the account we cannot sign into from here.
